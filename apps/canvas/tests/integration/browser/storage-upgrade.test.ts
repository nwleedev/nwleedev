import assert from "node:assert/strict"
import type { Page } from "playwright"
import { test, type OpenContext } from "./context.ts"

const origin = "http://127.0.0.1:5173"
const setupUrl = `${origin}/storage-upgrade-test`
const original = { width: 80, height: 60 }
const color = [36, 120, 165] as const
const timestamp = "2026-11-10T08:09:10.123Z"
const project = { id: "first-project", title: "이전 프로젝트", revision: 3 }
const asset = { id: "first-image", mimeType: "image/png", originalWidth: original.width, originalHeight: original.height }
const placement = { id: "first-placement", assetId: asset.id, x: 48, y: 30, width: 120, height: 90, zIndex: 0, quality: 73 }
const secondPlacement = { id: "second-placement", assetId: asset.id, x: 220, y: 30, width: 120, height: 90, zIndex: 1, quality: 80 }
const memo = { id: "first-memo", placementId: placement.id, side: "bottom", width: 120, height: 72 }
const hiddenEmptyMemo = { id: "hidden-empty-memo", placementId: secondPlacement.id, side: "bottom", hidden: true, width: 120, height: 72 }
const invalidProject = { id: "last-project", title: "복구할 프로젝트", updatedAt: "invalid timestamp", revision: 1 }

async function openSetup(openContext: OpenContext) {
  const context = await openContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  await context.route(setupUrl, (route) => route.fulfill({ contentType: "text/html", body: "<title>이전 저장소</title>" }))
  await page.goto(setupUrl)
  return { context, page }
}

async function seed(page: Page, version: 1 | 2 | 3 | 4, corrupt = false) {
  const png = version === 1 ? "" : await page.evaluate(({ original, color }) => {
    const canvas = document.createElement("canvas")
    Object.assign(canvas, original)
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    context.fillStyle = `rgb(${color.join(",")})`
    context.fillRect(0, 0, canvas.width, canvas.height)
    return canvas.toDataURL("image/png").split(",")[1]
  }, { original, color })

  const connection = await page.evaluateHandle((input) => new Promise<IDBDatabase>((resolve, reject) => {
    const { asset, corrupt, hiddenEmptyMemo, invalidProject, memo, placement, png, project, secondPlacement, timestamp, version } = input
    const request = indexedDB.open("canvas", version)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
    request.onupgradeneeded = () => {
      const db = request.result
      const projects = db.createObjectStore("projects", { keyPath: "id" })
      projects.createIndex("updatedAt", "updatedAt")
      projects.add({ ...project, updatedAt: version >= 3 ? Date.parse(timestamp) : timestamp })
      if (corrupt) projects.add(invalidProject)
      if (version < 2) return

      const assets = db.createObjectStore("assets", { keyPath: ["projectId", "id"] })
      const placements = db.createObjectStore("placements", { keyPath: "id" })
      placements.createIndex("projectOrder", ["projectId", "zIndex"])
      placements.createIndex("asset", ["projectId", "assetId"])
      const memos = db.createObjectStore("memos", { keyPath: "id" })
      memos.createIndex("placement", "placementId", { unique: true })
      if (version >= 4) db.createObjectStore("memoUpdates", { keyPath: ["memoId", "updateId"] })
      const original = new Blob([Uint8Array.from(atob(png), (byte) => byte.charCodeAt(0))], { type: asset.mimeType })
      assets.add({ ...asset, original, projectId: project.id })
      placements.add({ ...placement, projectId: project.id })
      placements.add({ ...secondPlacement, projectId: project.id })
      memos.add(memo)
      memos.add(hiddenEmptyMemo)
    }
  }), { asset, corrupt, hiddenEmptyMemo, invalidProject, memo, placement, png, project, secondPlacement, timestamp, version })

  return { connection }
}

async function checkProject(page: Page) {
  const card = page.getByRole("link", { name: new RegExp(project.title) })
  await card.waitFor()
  assert.equal(Date.parse(await card.locator("time").getAttribute("datetime") ?? ""), Date.parse(timestamp))
  await card.click()
  await page.waitForURL(`**/projects/${project.id}`)
  await page.getByRole("button", { name: "이미지 추가", exact: true }).waitFor()
}

async function inspectDatabaseV5(page: Page) {
  return page.evaluate(() => new Promise<{
    version: number
    stores: string[]
    memoIndexes: string[]
    placements: unknown[]
    memos: unknown[]
    groups: unknown[]
  }>((resolve, reject) => {
    const request = indexedDB.open("canvas")
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction(["placements", "memos", "groups"])
      const pReq = tx.objectStore("placements").getAll()
      const mReq = tx.objectStore("memos").getAll()
      const gReq = tx.objectStore("groups").getAll()
      const memoIndexes = Array.from(tx.objectStore("memos").indexNames)
      tx.oncomplete = () => {
        resolve({
          version: db.version,
          stores: Array.from(db.objectStoreNames).sort(),
          memoIndexes,
          placements: pReq.result,
          memos: mReq.result,
          groups: gReq.result,
        })
        db.close()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
    }
  }))
}

for (const version of [1, 2, 3, 4] as const) {
  test(`IndexedDB 버전 ${version}에서 저장한 프로젝트를 v5로 업그레이드하고 단독 메모로 변환한다`, async ({ openContext }) => {
    const { page } = await openSetup(openContext)
    const { connection } = await seed(page, version)
    await connection.evaluate((db) => db.close())
    await page.goto(origin)
    await checkProject(page)
    const snapshot = await inspectDatabaseV5(page)
    assert.equal(snapshot.version, 5)
    assert.deepEqual(snapshot.stores, ["assets", "groups", "memoUpdates", "memos", "placements", "projects"])
    assert.deepEqual(snapshot.memoIndexes, ["projectOrder"])
    if (version >= 2) {
      assert.deepEqual(snapshot.memos, [
        {
          id: memo.id,
          projectId: project.id,
          x: placement.x,
          y: placement.y + placement.height,
          zIndex: placement.zIndex + 1,
          width: memo.width,
          height: memo.height,
        },
      ])
      assert.deepEqual(
        (snapshot.placements as Array<{ id: string; registrationOrder: number; border: { enabled: boolean; width: number; color: string } }>)
          .map((p) => ({ id: p.id, registrationOrder: p.registrationOrder, border: p.border }))
          .sort((a, b) => a.registrationOrder - b.registrationOrder),
        [
          { id: placement.id, registrationOrder: 1, border: { enabled: true, width: 1, color: "#000000" } },
          { id: secondPlacement.id, registrationOrder: 2, border: { enabled: true, width: 1, color: "#000000" } },
        ],
      )
    }
  })
}

test("이전 탭이 저장소 연결을 닫으면 대기 중인 프로젝트 목록이 열린다", async ({ openContext }) => {
  const { context, page: oldTab } = await openSetup(openContext)
  const { connection } = await seed(oldTab, 2)
  await connection.evaluate((db) => {
    db.onversionchange = (event) => {
      document.body.textContent = `업그레이드 요청 ${event.oldVersion} → ${event.newVersion}`
    }
  })
  const page = await context.newPage()
  await page.goto(origin)
  await oldTab.getByText("업그레이드 요청 2 → 5").waitFor()
  await page.getByRole("progressbar", { name: "프로젝트를 불러오는 중입니다." }).waitFor()
  assert.equal(await page.getByRole("link", { name: new RegExp(project.title) }).count(), 0)
  await connection.evaluate((db) => db.close())
  await checkProject(page)
})

test("시각 변환 실패 시 기존 버전과 저장값을 보존하고 수정 후 v5로 업그레이드한다", async ({ openContext }) => {
  const { context, page } = await openSetup(openContext)
  const { connection } = await seed(page, 2, true)
  await connection.evaluate((db) => db.close())
  await page.goto(origin)
  await page.getByRole("alert").filter({ hasText: "프로젝트를 불러오지 못했습니다." }).waitFor()

  const repair = await context.newPage()
  await repair.goto(setupUrl)
  const preserved = await repair.evaluate(({ invalidProject, timestamp }) => new Promise((resolve, reject) => {
    const request = indexedDB.open("canvas", 2)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const transaction = db.transaction("projects", "readwrite")
      const projects = transaction.objectStore("projects")
      const records = projects.getAll()
      projects.put({ ...invalidProject, updatedAt: timestamp })
      transaction.onabort = () => {
        db.close()
        reject(transaction.error)
      }
      transaction.oncomplete = () => {
        resolve({ version: db.version, stores: Array.from(db.objectStoreNames), records: records.result })
        db.close()
      }
    }
  }), { invalidProject, timestamp })
  assert.deepEqual(preserved, {
    version: 2, stores: ["assets", "memos", "placements", "projects"],
    records: [{ ...project, updatedAt: timestamp }, invalidProject],
  })
  await page.getByRole("button", { name: "다시 시도", exact: true }).click()
  await checkProject(page)
  const snapshot = await inspectDatabaseV5(page)
  assert.equal(snapshot.version, 5)
})
