import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { BlobReader, TextWriter, Uint8ArrayWriter, ZipReader } from "@zip.js/zip.js"
import { chromium, type Page } from "playwright"

const origin = "http://127.0.0.1:5173"
const setupUrl = `${origin}/storage-upgrade-test`
const temporaryRoot = new URL("../../../../temps/", import.meta.url)
const original = { width: 80, height: 60 }
const color = [36, 120, 165] as const
const timestamp = "2026-11-10T08:09:10.123Z"
const project = { id: "first-project", title: "이전 프로젝트", revision: 3 }
const asset = { id: "first-image", mimeType: "image/png", originalWidth: original.width, originalHeight: original.height }
const placement = { id: "first-placement", assetId: asset.id, x: 48, y: 30, width: 120, height: 90, zIndex: 0, quality: 73 }
const memo = { id: "first-memo", placementId: placement.id, side: "bottom", width: 120, height: 72 }
const invalidProject = { id: "last-project", title: "복구할 프로젝트", updatedAt: "invalid timestamp", revision: 1 }

async function openSetup(t: TestContext) {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-storage-upgrade-", temporaryRoot)))
  const context = await chromium.launchPersistentContext(profile, {
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
  })
  t.after(async () => {
    await context.close()
    await rm(profile, { recursive: true, force: true })
  })
  const page = context.pages()[0]
  await context.route(setupUrl, (route) => route.fulfill({ contentType: "text/html", body: "<title>이전 저장소</title>" }))
  await page.goto(setupUrl)
  return { context, page }
}

async function seed(page: Page, version: 1 | 2 | 3, corrupt = false) {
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
    const { asset, corrupt, invalidProject, memo, placement, png, project, timestamp, version } = input
    const request = indexedDB.open("canvas", version)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
    request.onupgradeneeded = () => {
      const db = request.result
      const projects = db.createObjectStore("projects", { keyPath: "id" })
      projects.createIndex("updatedAt", "updatedAt")
      projects.add({ ...project, updatedAt: version === 3 ? Date.parse(timestamp) : timestamp })
      if (corrupt) projects.add(invalidProject)
      if (version < 2) return

      const assets = db.createObjectStore("assets", { keyPath: ["projectId", "id"] })
      const placements = db.createObjectStore("placements", { keyPath: "id" })
      placements.createIndex("projectOrder", ["projectId", "zIndex"])
      placements.createIndex("asset", ["projectId", "assetId"])
      const memos = db.createObjectStore("memos", { keyPath: "id" })
      memos.createIndex("placement", "placementId", { unique: true })
      const original = new Blob([Uint8Array.from(atob(png), (byte) => byte.charCodeAt(0))], { type: asset.mimeType })
      assets.add({ ...asset, original, projectId: project.id })
      placements.add({ ...placement, projectId: project.id })
      memos.add(memo)
    }
  }), { asset, corrupt, invalidProject, memo, placement, png, project, timestamp, version })

  return { connection, bytes: Buffer.from(png, "base64") }
}

async function checkProject(page: Page) {
  const card = page.getByRole("link", { name: new RegExp(project.title) })
  await card.waitFor()
  assert.equal(Date.parse(await card.locator("time").getAttribute("datetime") ?? ""), Date.parse(timestamp))
  await card.click()
  await page.waitForURL(`**/projects/${project.id}`)
  await page.getByRole("button", { name: "이미지 추가", exact: true }).waitFor()
}

async function waitForImage(page: Page) {
  await page.waitForFunction(({ color, placement }) => {
    const canvas = document.querySelector('[role="region"][aria-label="캔버스"] canvas')
    if (!(canvas instanceof HTMLCanvasElement)) return false
    const context = canvas.getContext("2d")
    if (!context) return false
    const pixel = context.getImageData(placement.x + 12, placement.y + 12, 1, 1).data
    return color.every((value, channel) => pixel[channel] === value)
  }, { color, placement })
}

async function checkSavedDocument(page: Page, bytes: Buffer, body = "") {
  await waitForImage(page)
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "편집용 ZIP 저장", exact: true }).click(),
  ])
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
  const archive = Buffer.concat(chunks)
  const reader = new ZipReader(new BlobReader(new Blob([new Uint8Array(archive)])))
  try {
    const entries = await reader.getEntries()
    const packedManifest = entries.find((entry) => entry.filename === "manifest.json")
    const packedImage = entries.find((entry) => entry.filename === "originals/0")
    assert.ok(packedManifest && !packedManifest.directory)
    assert.ok(packedImage && !packedImage.directory)
    const manifest: unknown = JSON.parse(await packedManifest.getData(new TextWriter()))
    assert.deepEqual(manifest, {
      format: "nwlee.canvas", version: 2, title: project.title,
      assets: [asset], placements: [placement], memos: [{ ...memo, body }],
    })
    assert.deepEqual(Buffer.from(await packedImage.getData(new Uint8ArrayWriter())), bytes)
  } finally {
    await reader.close()
  }
  return { name: download.suggestedFilename(), buffer: archive, mimeType: "application/zip" }
}

async function openMemo(page: Page) {
  await waitForImage(page)
  const canvas = page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas").first()
  const box = await canvas.boundingBox()
  assert.ok(box)
  const x = box.x + placement.x + placement.width / 2
  const y = box.y + placement.y + placement.height + memo.height / 2
  await page.mouse.dblclick(x, y)
  return page.getByRole("textbox", { name: "메모", exact: true })
}

for (const version of [1, 3] as const) {
  test(`IndexedDB 버전 ${version}에서 저장한 프로젝트를 최신 편집기에서 열 수 있다`, async (t) => {
    const { page } = await openSetup(t)
    const { connection, bytes } = await seed(page, version)
    await connection.evaluate((db) => db.close())
    await page.goto(origin)
    await checkProject(page)
    if (version > 1) await checkSavedDocument(page, bytes)
  })
}

test("IndexedDB 버전 2 프로젝트를 열고 메모를 편집한 뒤 ZIP으로 복원한다", async (t) => {
  const { page } = await openSetup(t)
  const { connection, bytes } = await seed(page, 2)
  await connection.evaluate((db) => db.close())
  await page.goto(origin)
  await checkProject(page)
  await checkSavedDocument(page, bytes)

  const body = "이전 프로젝트에서 새로 작성한 메모"
  await (await openMemo(page)).fill(body)
  const file = await checkSavedDocument(page, bytes, body)
  const originalAddress = page.url()
  await page.getByRole("link", { name: "프로젝트 목록" }).click()
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).click()
  await (await chooser).setFiles(file)
  const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기" })
  await dialog.getByRole("button", { name: "불러오기", exact: true }).click()
  await page.waitForURL("**/projects/*")
  assert.notEqual(page.url(), originalAddress)
  assert.equal(await (await openMemo(page)).inputValue(), body)
})

test("이전 탭이 저장소 연결을 닫으면 대기 중인 프로젝트 목록이 열린다", async (t) => {
  const { context, page: oldTab } = await openSetup(t)
  const { connection } = await seed(oldTab, 2)
  await connection.evaluate((db) => {
    db.onversionchange = (event) => {
      document.body.textContent = `업그레이드 요청 ${event.oldVersion} → ${event.newVersion}`
    }
  })
  const page = await context.newPage()
  await page.goto(origin)
  await oldTab.getByText("업그레이드 요청 2 → 4").waitFor()
  await page.getByRole("progressbar", { name: "프로젝트를 불러오는 중입니다." }).waitFor()
  assert.equal(await page.getByRole("link", { name: new RegExp(project.title) }).count(), 0)
  await connection.evaluate((db) => db.close())
  await checkProject(page)
})

test("시각 변환 실패 시 기존 버전과 저장값을 보존하고 수정 후 다시 열 수 있다", async (t) => {
  const { context, page } = await openSetup(t)
  const { connection, bytes } = await seed(page, 2, true)
  await connection.evaluate((db) => db.close())
  await page.goto(origin)
  await page.getByRole("alert").filter({ hasText: "브라우저에 저장된 프로젝트를 불러오지 못했습니다." }).waitFor()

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
  await checkSavedDocument(page, bytes)
})
