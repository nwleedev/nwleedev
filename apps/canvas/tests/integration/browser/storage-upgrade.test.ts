import assert from "node:assert/strict"
import type { Page } from "@playwright/test"
import { test } from "../../support/playwright/fixtures.ts"
import {
  inspectCanvasDatabase,
  openSeedPage,
  seedLegacyDatabase,
} from "../../support/playwright/indexeddb-seed.ts"

const timestamp = "2026-11-10T08:09:10.123Z"
const project = { id: "first-project", title: "이전 프로젝트", revision: 3 }
const placement = { id: "first-placement", x: 48, y: 30, height: 90, zIndex: 0 }
const secondPlacementId = "second-placement"
const memo = { id: "first-memo", width: 120, height: 72 }
const invalidProject = { id: "last-project", title: "복구할 프로젝트", updatedAt: "invalid timestamp", revision: 1 }

async function checkProject(page: Page) {
  const card = page.getByRole("link", { name: new RegExp(project.title) })
  await card.waitFor()
  assert.equal(Date.parse(await card.locator("time").getAttribute("datetime") ?? ""), Date.parse(timestamp))
  await card.click()
  await page.waitForURL(`**/projects/${project.id}`)
  await page.getByRole("button", { name: "이미지 추가", exact: true }).waitFor()
}

for (const version of [1, 2, 3, 4] as const) {
  test(`IndexedDB 버전 ${version}에서 저장한 프로젝트를 v5로 업그레이드하고 단독 메모로 변환한다`, async ({ openContext }) => {
    const { page } = await openSeedPage(openContext)
    const connection = await seedLegacyDatabase(page, { version, project, timestamp })
    await connection.evaluate((db) => db.close())
    await connection.dispose()
    await page.goto("/")
    await checkProject(page)
    const snapshot = await inspectCanvasDatabase(page)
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
        snapshot.placements
          .map((entry) => ({
            id: entry.id,
            registrationOrder: entry.registrationOrder,
            border: entry.border,
          }))
          .sort((left, right) => Number(left.registrationOrder) - Number(right.registrationOrder)),
        [
          { id: placement.id, registrationOrder: 1, border: { enabled: true, width: 1, color: "#000000" } },
          { id: secondPlacementId, registrationOrder: 2, border: { enabled: true, width: 1, color: "#000000" } },
        ],
      )
    }
  })
}

test("이전 탭이 저장소 연결을 닫으면 대기 중인 프로젝트 목록이 열린다", async ({ openContext }) => {
  const { context, page: oldTab } = await openSeedPage(openContext)
  const connection = await seedLegacyDatabase(oldTab, { version: 2, project, timestamp })
  await connection.evaluate((db) => {
    db.onversionchange = (event) => {
      document.body.textContent = `업그레이드 요청 ${event.oldVersion} → ${event.newVersion}`
    }
  })
  const page = await context.newPage()
  await page.goto("/")
  await oldTab.getByText("업그레이드 요청 2 → 5").waitFor()
  await page.getByRole("progressbar", { name: "프로젝트를 불러오는 중입니다." }).waitFor()
  assert.equal(await page.getByRole("link", { name: new RegExp(project.title) }).count(), 0)
  await connection.evaluate((db) => db.close())
  await connection.dispose()
  await checkProject(page)
})

test("시각 변환 실패 시 기존 버전과 저장값을 보존하고 수정 후 v5로 업그레이드한다", async ({ openContext, runtimeErrors }) => {
  runtimeErrors.allowPageError(/Invalid project record|AbortError/)
  const { context, page } = await openSeedPage(openContext)
  const connection = await seedLegacyDatabase(page, { version: 2, corrupt: true, project, timestamp })
  await connection.evaluate((db) => db.close())
  await connection.dispose()
  await page.goto("/")
  await page.getByRole("alert").filter({ hasText: "프로젝트를 불러오지 못했습니다." }).waitFor()

  const repair = await context.newPage()
  await repair.goto("/storage-upgrade-test")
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
  const snapshot = await inspectCanvasDatabase(page)
  assert.equal(snapshot.version, 5)
})

test("버전 4의 비정수 zIndex 단독 메모를 v5 업그레이드 시 유효한 정수 zIndex로 정규화한다", async ({ openContext }) => {
  const { page } = await openSeedPage(openContext)
  const connection = await seedLegacyDatabase(page, {
    version: 4,
    project,
    timestamp,
    standaloneNonIntegerZMemo: {
      id: "legacy-detached-memo",
      x: 120,
      y: 140,
      width: 180,
      height: 90,
      zIndex: 2.5,
    },
  })
  await connection.evaluate((db) => db.close())
  await connection.dispose()
  await page.goto("/")
  await checkProject(page)
  const snapshot = await inspectCanvasDatabase(page)
  assert.equal(snapshot.version, 5)
  const detachedMemo = snapshot.memos.find((entry) => entry.id === "legacy-detached-memo")
  assert.ok(detachedMemo)
  assert.equal(typeof detachedMemo.zIndex, "number")
  assert.equal(Number.isInteger(detachedMemo.zIndex), true)
})
