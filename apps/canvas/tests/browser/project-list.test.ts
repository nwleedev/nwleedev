import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { TextReader, Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from "@zip.js/zip.js"
import { chromium, type JSHandle, type Locator, type Page } from "playwright"

import { prepareEditorScene } from "./editor-scene.ts"

const origin = "http://127.0.0.1:5173"
const temporaryRoot = new URL("../../../../temps/", import.meta.url)

type Color = readonly [number, number, number]
type Image = { name: string; color: Color }
type Placement = { id: string; projectId: string; zIndex: number; quality: number; width: number; updatedAt?: number }
type Project = { id: string; title: string; updatedAt: number; createdAt?: number; revision: number }

async function projects(page: Page): Promise<Project[]> {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<Project[]>((resolve, reject) => {
        const request = database.transaction("projects").objectStore("projects").getAll()
        request.onsuccess = () => resolve(request.result as Project[])
        request.onerror = () => reject(request.error)
      })
    } finally {
      database.close()
    }
  })
}

async function project(page: Page, id: string): Promise<Project> {
  const saved = (await projects(page)).find((entry) => entry.id === id)
  assert.ok(saved)
  return saved
}

async function setProjectDates(page: Page, dates: readonly { id: string; updatedAt: number; createdAt?: number }[]) {
  await page.evaluate(async (entries) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const transaction = database.transaction("projects", "readwrite")
      const store = transaction.objectStore("projects")
      for (const { id, updatedAt, createdAt } of entries) {
        const saved = await new Promise<Project>((resolve, reject) => {
          const request = store.get(id)
          request.onsuccess = () => resolve(request.result as Project)
          request.onerror = () => reject(request.error)
        })
        if (!saved) throw new Error(`Project ${id} is unavailable`)
        const next = { ...saved, updatedAt }
        if (createdAt === undefined) delete next.createdAt
        else next.createdAt = createdAt
        store.put(next)
      }
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error)
        transaction.onerror = () => reject(transaction.error)
      })
    } finally {
      database.close()
    }
  }, dates)
}

async function imageFiles(page: Page, images: readonly Image[]) {
  const encoded = await page.evaluate((items) => items.map(({ name, color }) => {
    const canvas = document.createElement("canvas")
    canvas.width = 80
    canvas.height = 60
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    context.fillStyle = `rgb(${color.join(", ")})`
    context.fillRect(0, 0, canvas.width, canvas.height)
    return { name, data: canvas.toDataURL("image/png").split(",")[1] }
  }), images)
  return encoded.map(({ name, data }) => ({ name, mimeType: "image/png", buffer: Buffer.from(data, "base64") }))
}

async function upload(page: Page, images: readonly Image[]) {
  const files = await imageFiles(page, images)
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "이미지 추가", exact: true }).click()
  await (await chooser).setFiles(files)
  const lastImage = images.at(-1)
  if (!lastImage) throw new Error("No image was provided")
  await imagePoint(page, lastImage.color)
}

async function imagePoint(page: Page, color: Color) {
  await prepareEditorScene(page)
  const point = await page.waitForFunction((target) => {
    const scene = window.readEditorScene?.()
    if (!scene) return false
    const { context, reference } = scene
    const { width, height } = reference
    const { data } = context.getImageData(0, 0, width, height)
    let left = width
    let right = -1
    let top = height
    let bottom = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4
        if (target.every((value, channel) => data[index + channel] === value)) {
          left = Math.min(left, x)
          right = Math.max(right, x)
          top = Math.min(top, y)
          bottom = Math.max(bottom, y)
        }
      }
    }
    if (right < left || bottom < top) return false
    const rect = reference.getBoundingClientRect()
    return { x: rect.left + (left + right) / 2, y: rect.top + (top + bottom) / 2 }
  }, color)
  return point.jsonValue() as Promise<{ x: number; y: number }>
}

async function openInspector(page: Page, color: Color) {
  const panel = page.getByRole("complementary", { name: "이미지 속성" })
  if (await panel.isVisible()) return
  const trigger = page.getByRole("button", { name: "이미지 속성", exact: true })
  if (await trigger.isVisible()) {
    await trigger.click()
    await panel.waitFor({ state: "visible" })
    return
  }
  const point = await imagePoint(page, color)
  await page.mouse.click(point.x, point.y)
  await panel.waitFor({ state: "visible" })
}

async function placements(page: Page): Promise<Placement[]> {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<Placement[]>((resolve, reject) => {
        const request = database.transaction("placements").objectStore("placements").getAll()
        request.onsuccess = () => resolve(request.result as Placement[])
        request.onerror = () => reject(request.error)
      })
    } finally {
      database.close()
    }
  })
}

async function waitForPlacements(page: Page, projectId: string, count: number) {
  await page.waitForFunction(async ({ projectId, count }) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const records = await new Promise<Placement[]>((resolve, reject) => {
        const request = database.transaction("placements").objectStore("placements").getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      return records.filter((placement) => placement.projectId === projectId).length === count
    } finally {
      database.close()
    }
  }, { projectId, count })
}

async function waitForSavedValue(page: Page, placementId: string, field: "quality" | "width", value: number) {
  await page.waitForFunction(async ({ placementId, field, value }) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const saved = await new Promise<Placement | undefined>((resolve, reject) => {
        const request = database.transaction("placements").objectStore("placements").get(placementId)
        request.onsuccess = () => resolve(request.result as Placement | undefined)
        request.onerror = () => reject(request.error)
      })
      return saved?.[field] === value
    } finally {
      database.close()
    }
  }, { placementId, field, value })
  const saved = (await placements(page)).find(({ id }) => id === placementId)
  assert.ok(saved)
  return saved
}

async function makeBackmostImageMostRecentlyEdited(page: Page, projectId: string) {
  await page.evaluate(async (id) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const transaction = database.transaction("placements", "readwrite")
      const store = transaction.objectStore("placements")
      const records = await new Promise<Placement[]>((resolve, reject) => {
        const request = store.getAll()
        request.onsuccess = () => resolve(request.result as Placement[])
        request.onerror = () => reject(request.error)
      })
      const backmost = records.filter(({ projectId }) => projectId === id)
        .sort((left, right) => left.zIndex - right.zIndex)[0]
      if (!backmost) throw new Error("Backmost image is unavailable")
      store.put({ ...backmost, updatedAt: Date.now() + 60_000 })
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error)
        transaction.onerror = () => reject(transaction.error)
      })
    } finally {
      database.close()
    }
  }, projectId)
}

async function createProject(page: Page) {
  await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
  await page.waitForURL("**/projects/*")
  return new URL(page.url()).pathname.split("/").at(-1) ?? ""
}

test("프로젝트 생성 저장이 연속 실패해도 기존 카드를 유지하고 알림을 갱신한 뒤 다시 생성한다", async (t) => {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-list-create-failure-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  const context = await chromium.launchPersistentContext(profile, { viewport: { width: 1440, height: 900 } })
  try {
    const page = context.pages()[0]
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    const existingId = await createProject(page)
    await page.getByRole("link", { name: "프로젝트 목록", exact: true }).click()
    const catalog = page.getByRole("list", { name: "프로젝트 목록", exact: true })
    const existing = catalog.getByRole("link", { name: "제목 없는 프로젝트", exact: true })
    await existing.waitFor()
    await page.clock.install()

    const restore = await page.evaluateHandle(() => {
      const descriptor = Object.getOwnPropertyDescriptor(IDBObjectStore.prototype, "add")
      if (!descriptor) throw new Error("IndexedDB add is unavailable")
      Object.defineProperty(IDBObjectStore.prototype, "add", {
        ...descriptor,
        value: function (this: IDBObjectStore, ...args: unknown[]) {
          if (this.name === "projects") throw new DOMException("Project write failed", "AbortError")
          return Reflect.apply(descriptor.value, this, args)
        },
      })
      return () => Object.defineProperty(IDBObjectStore.prototype, "add", descriptor)
    })

    try {
      const notice = page.getByRole("status").filter({ hasText: "프로젝트를 만들지 못했습니다. 다시 시도해 주세요." })
      await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
      await notice.waitFor({ state: "visible" })
      assert.equal(new URL(page.url()).pathname, "/")
      assert.equal(await existing.isVisible(), true)
      assert.deepEqual((await projects(page)).map(({ id }) => id), [existingId])

      await page.clock.runFor(2500)
      await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
      await notice.waitFor({ state: "visible" })
      assert.equal(await notice.count(), 1)
      await page.clock.runFor(2000)
      assert.equal(await notice.isVisible(), true)
      assert.equal(await existing.isVisible(), true)
      await page.clock.runFor(2200)
      await notice.waitFor({ state: "hidden" })
      assert.deepEqual((await projects(page)).map(({ id }) => id), [existingId])
    } finally {
      await restore.evaluate((reset: () => void) => reset())
      await restore.dispose()
    }

    await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
    await page.waitForURL("**/projects/*")
    assert.equal((await projects(page)).length, 2)
  } finally {
    await context.close()
  }
})

async function renameProject(page: Page, previous: string, next: string) {
  await page.getByRole("heading", { name: previous, exact: true }).hover()
  await page.getByRole("button", { name: "프로젝트 제목 수정", exact: true }).click()
  await page.getByRole("textbox", { name: "프로젝트 제목", exact: true }).fill(next)
  await page.getByRole("button", { name: "제목 변경 완료", exact: true }).click()
  await page.getByRole("heading", { name: next, exact: true }).waitFor()
}

async function expectCardTitles(page: Page, expected: readonly string[]) {
  const headings = page.getByRole("main").getByRole("link").getByRole("heading", { level: 2 })
  for (const [index, title] of expected.entries()) {
    const heading = page.getByRole("heading", { name: title, exact: true, level: 2 })
    await headings.nth(index).and(heading).waitFor()
  }
  assert.deepEqual(await headings.allTextContents(), expected)
}

async function chooseSort(page: Page, name: string) {
  const trigger = page.getByRole("button", { name: "필터", exact: true })
  await trigger.click()
  const filter = page.getByRole("dialog", { name: "프로젝트 필터", exact: true })
  const sort = filter.getByRole("button", { name: /정렬/ })
  await expectFullyExposed(sort)
  await sort.click()
  await page.getByRole("option", { name, exact: true }).click()
  await filter.getByRole("button", { name: "확인", exact: true }).click()
  await filter.waitFor({ state: "hidden" })
}

async function swipeVertically(
  page: Page, { x, y }: { x: number; y: number }, distance: number, steps: number,
  duringSwipe?: () => Promise<void>,
) {
  const input = await page.context().newCDPSession(page)
  try {
    await input.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
    try {
      for (let step = 1; step <= steps; step += 1) {
        await input.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + distance * (step / steps) }] })
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
        if (step === Math.floor(steps / 2)) await duringSwipe?.()
      }
    } finally {
      await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    }
  } finally {
    await input.detach()
  }
}

async function swipeVerticallyFrom(target: Locator, distance: number, steps = 4) {
  const box = await target.boundingBox()
  assert.ok(box)
  const page = target.page()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const viewport = page.viewportSize()
  assert.ok(viewport && x >= 0 && x < viewport.width && y >= 0 && y < viewport.height)
  await swipeVertically(page, { x, y }, distance, steps)
}

async function returnToList(page: Page) {
  await page.getByRole("link", { name: "프로젝트 목록", exact: true }).click()
  await page.waitForURL(origin + "/")
  await page.getByRole("heading", { name: "프로젝트", exact: true }).waitFor()
}

async function downloadArchive(page: Page) {
  const menu = page.getByRole("button", { name: "파일 메뉴", exact: true })
  const mobile = await menu.isVisible()
  if (mobile) await menu.click()
  const action = page.getByRole(mobile ? "menuitem" : "button", { name: "편집용 ZIP 저장", exact: true })
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    action.click(),
  ])
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
  return { name: download.suggestedFilename(), mimeType: "application/zip", buffer: Buffer.concat(chunks) }
}

type Archive = Awaited<ReturnType<typeof downloadArchive>>

async function activate(target: Locator, touch: boolean) {
  if (!touch) {
    await target.click()
    return
  }
  await expectFullyExposed(target)
  const box = await target.boundingBox()
  assert.ok(box)
  await target.page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
}

async function chooseImportFile(button: Locator, file: Archive, touch: boolean) {
  const chooser = button.page().waitForEvent("filechooser")
  await activate(button, touch)
  await (await chooser).setFiles(file)
}

async function projectCardPoint(page: Page) {
  const card = page.getByRole("link", { name: /제목 없는 프로젝트/ })
  await card.getByRole("img", { name: "캔버스 미리보기", exact: true }).waitFor()
  const bounds = await card.boundingBox()
  assert.ok(bounds)
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 6 }
}

async function activateOutside(page: Page, dialog: Locator, point: { x: number; y: number }, touch: boolean) {
  const bounds = await dialog.boundingBox()
  assert.ok(bounds && (point.y < bounds.y || point.x < bounds.x || point.x > bounds.x + bounds.width),
    `목록 카드 입력 지점 ${JSON.stringify(point)}이 대화상자 ${JSON.stringify(bounds)} 바깥에 있어야 한다`)
  if (touch) await page.touchscreen.tap(point.x, point.y)
  else await page.mouse.click(point.x, point.y)
  assert.equal(page.url(), origin + "/")
}

async function expectIconOnly(button: Locator) {
  assert.equal(await button.innerText(), "", "복구 버튼은 화면에 텍스트를 표시하지 않아야 한다")
  assert.equal(await button.locator("svg").isVisible(), true)
}

async function archiveErrors(original: Uint8Array) {
  const unsupported = new ZipWriter(new Uint8ArrayWriter())
  await unsupported.add("manifest.json", new TextReader(JSON.stringify({
    format: "nwlee.canvas", version: 999, title: "Unsupported archive", assets: [], placements: [], memos: [],
  })))
  const overLimit = new ZipWriter(new Uint8ArrayWriter())
  const names = Array.from({ length: 11 }, (_, index) => `image-${index + 1}.png`)
  await overLimit.add("manifest.json", new TextReader(JSON.stringify({
    format: "nwlee.canvas", version: 2, title: "Over limit archive",
    assets: names.map((name) => ({ id: name, name, mimeType: "image/png", originalWidth: 80, originalHeight: 60 })),
    placements: [], memos: [],
  })))
  for (const [index] of names.entries()) await overLimit.add(`originals/${index}`, new Uint8ArrayReader(original))
  return [
    { name: "invalid.zip", buffer: Buffer.from("Invalid archive"), reason: "프로젝트 편집 정보를 읽지 못했습니다." },
    { name: "unsupported.zip", buffer: Buffer.from(await unsupported.close()), reason: "지원하지 않는 ZIP 버전입니다." },
    { name: "over-limit.zip", buffer: Buffer.from(await overLimit.close()), reason: "ZIP에 넣을 수 있는 원본 이미지는 최대 10장입니다." },
  ]
}

async function holdArchiveRead(page: Page, filename: string) {
  return page.evaluateHandle((name) => {
    const archiveSlices = new WeakSet<Blob>()
    const slice = Blob.prototype.slice
    const arrayBuffer = Blob.prototype.arrayBuffer
    const isArchive = (blob: Blob) => archiveSlices.has(blob) || (blob instanceof File && blob.name === name)
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => { release = resolve })
    Blob.prototype.slice = function (start, end, type) {
      const part = slice.call(this, start, end, type)
      if (isArchive(this)) archiveSlices.add(part)
      return part
    }
    Blob.prototype.arrayBuffer = async function () {
      if (isArchive(this)) await held
      return arrayBuffer.call(this)
    }
    return () => {
      Blob.prototype.slice = slice
      Blob.prototype.arrayBuffer = arrayBuffer
      release()
    }
  }, filename)
}

async function holdArchivePreview(page: Page) {
  return page.evaluateHandle(() => {
    const postMessage = Worker.prototype.postMessage
    const messages: (() => void)[] = []
    Worker.prototype.postMessage = function (this: Worker, ...args: [message: unknown, options?: StructuredSerializeOptions | Transferable[]]) {
      const message = args[0]
      const send = () => Reflect.apply(postMessage, this, args)
      if (message && typeof message === "object" && "scale" in message) messages.push(send)
      else send()
    }
    return () => {
      Worker.prototype.postMessage = postMessage
      for (const send of messages) send()
    }
  })
}

async function holdProjectWrites(page: Page) {
  return page.evaluateHandle(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const transaction = database.transaction("projects", "readwrite")
    const projects = transaction.objectStore("projects")
    let locked = true
    function keepActive() {
      if (locked) projects.count().onsuccess = keepActive
    }
    transaction.addEventListener("complete", () => database.close(), { once: true })
    keepActive()
    return () => { locked = false }
  })
}

async function expectCanvasPreview(
  card: Locator, colors: readonly Color[], covered: readonly Color[] = [], layout: "desktop" | "mobile" = "desktop",
) {
  const image = card.getByRole("img", { name: "캔버스 미리보기", exact: true })
  await image.waitFor()
  assert.equal(await card.locator("img").count(), 1)
  const result = await image.evaluate(async (node, expected) => {
    if (!(node instanceof HTMLImageElement)) throw new Error("Card image is unavailable")
    await node.decode()
    const canvas = document.createElement("canvas")
    canvas.width = node.naturalWidth
    canvas.height = node.naturalHeight
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    context.drawImage(node, 0, 0)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    const found = new Set<string>()
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] === 255) found.add(pixels.slice(index, index + 3).join(","))
    }
    const { width, height } = node.getBoundingClientRect()
    return { present: expected.map((color) => found.has(color.join(","))), aspectRatio: width / height }
  }, [...colors, ...covered])
  const visible = colors.map(() => true)
  const hidden = covered.map(() => false)
  assert.deepEqual(result.present, [...visible, ...hidden], "the composite preserves the visible order of overlapping images")
  const expectedRatio = 16 / (layout === "desktop" ? 10 : 8.5)
  assert.ok(Math.abs(result.aspectRatio - expectedRatio) < 0.02, "the card preview keeps its aspect ratio")
}

async function expectCardDescription(card: Locator, expectedTitle: string) {
  const time = (await card.locator("time").textContent())?.trim()
  assert.ok(time)
  const description = await card.evaluate((node) => {
    const id = node.getAttribute("aria-describedby")
    return id && node.ownerDocument.getElementById(id)?.textContent
  })
  assert.equal(description?.trim(), time)
  assert.equal(await card.getByRole("heading", { name: expectedTitle, exact: true }).count(), 1)
}

async function expectMatchingCardHeights(first: Locator, second: Locator) {
  const measurements = await Promise.all([first, second].map((card) => card.evaluate((node) => {
    const cardBox = node.getBoundingClientRect()
    const preview = node.querySelector(".project-card-preview")?.getBoundingClientRect()
    const title = node.querySelector("h2")?.getBoundingClientRect()
    const time = node.querySelector("time")?.getBoundingClientRect()
    if (!preview || !title || !time) throw new Error("Project card content is unavailable")
    return {
      height: cardBox.height,
      previewHeight: preview.height,
      titleTop: title.top - cardBox.top,
      titleBottom: title.bottom - cardBox.top,
      timeTop: time.top - cardBox.top,
    }
  })))
  for (const key of ["height", "previewHeight", "titleTop"] as const) {
    assert.ok(Math.abs(measurements[0][key] - measurements[1][key]) < 1, `${key} matches across loaded cards`)
  }
  for (const measurement of measurements) {
    assert.ok(measurement.timeTop >= measurement.titleBottom, "the timestamp follows the project title")
  }
}

test("new projects record their creation time and preserve it after editing", async (t) => {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-list-created-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  const context = await chromium.launchPersistentContext(profile, { viewport: { width: 1440, height: 900 } })
  try {
    const page = context.pages()[0]
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    const beforeCreate = Date.now()
    const originalId = await createProject(page)
    const afterCreate = Date.now()
    const original = await project(page, originalId)
    assert.ok(Number.isSafeInteger(original.createdAt))
    assert.ok(original.createdAt! >= beforeCreate && original.createdAt! <= afterCreate)
    assert.equal(original.updatedAt, original.createdAt)

    await renameProject(page, "제목 없는 프로젝트", "원본")
    assert.equal((await project(page, originalId)).createdAt, original.createdAt)
  } finally {
    await context.close()
  }
})

test("ZIP import records a new local creation time and preserves it after editing", async (t) => {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-list-import-date-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  const context = await chromium.launchPersistentContext(profile, { viewport: { width: 1440, height: 900 } })
  try {
    const page = context.pages()[0]
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    const originalId = await createProject(page)
    await renameProject(page, "제목 없는 프로젝트", "원본")
    const original = await project(page, originalId)
    const archive = await downloadArchive(page)
    await returnToList(page)

    const chooser = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).click()
    await (await chooser).setFiles(archive)
    const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기" })
    await dialog.getByText(archive.name, { exact: true }).waitFor()
    const beforeImport = Date.now()
    await dialog.getByRole("button", { name: "불러오기", exact: true }).click()
    await page.waitForURL("**/projects/*")
    const afterImport = Date.now()
    const importedId = new URL(page.url()).pathname.split("/").at(-1) ?? ""
    assert.notEqual(importedId, originalId)
    const imported = await project(page, importedId)
    assert.ok(Number.isSafeInteger(imported.createdAt))
    assert.ok(imported.createdAt! >= beforeImport && imported.createdAt! <= afterImport)
    assert.equal(imported.updatedAt, imported.createdAt)
    assert.notEqual(imported.createdAt, original.createdAt)

    await renameProject(page, "원본", "복원한 프로젝트")
    assert.equal((await project(page, importedId)).createdAt, imported.createdAt)
  } finally {
    await context.close()
  }
})

test("project filters sort both layouts, apply name searches, and preserve missing creation dates", async (t) => {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-list-sort-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  const context = await chromium.launchPersistentContext(profile, { viewport: { width: 1440, height: 900 } })
  try {
    const page = context.pages()[0]
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    const entries = [
      { title: "오후", createdAt: Date.UTC(2020, 0, 1), updatedAt: Date.UTC(2024, 5, 1) },
      { title: "가을", createdAt: Date.UTC(2021, 0, 1), updatedAt: Date.UTC(2024, 0, 1) },
      { title: "봄", createdAt: Date.UTC(2022, 0, 1), updatedAt: Date.UTC(2024, 11, 1) },
      { title: "도토리", updatedAt: Date.UTC(2024, 8, 1) },
      { title: "하늘", updatedAt: Date.UTC(2024, 2, 1) },
    ]
    const ids: string[] = []
    for (const { title } of entries) {
      ids.push(await createProject(page))
      await renameProject(page, "제목 없는 프로젝트", title)
      await returnToList(page)
    }
    await setProjectDates(page, entries.map((entry, index) => ({ id: ids[index], ...entry })))
    await page.reload()
    await expectCardTitles(page, ["봄", "도토리", "오후", "하늘", "가을"])
    assert.equal(await page.getByRole("button", { name: "필터", exact: true }).isVisible(), true)

    await chooseSort(page, "생성 날짜순")
    await expectCardTitles(page, ["오후", "가을", "봄", "도토리", "하늘"])
    await chooseSort(page, "이름순")
    await expectCardTitles(page, ["가을", "도토리", "봄", "오후", "하늘"])
    await chooseSort(page, "최신 업데이트순")
    await expectCardTitles(page, ["봄", "도토리", "오후", "하늘", "가을"])

    await page.getByRole("link", { name: /오후/ }).click()
    await renameProject(page, "오후", "여름")
    assert.equal((await project(page, ids[0])).createdAt, entries[0].createdAt)
    await returnToList(page)
    await expectCardTitles(page, ["여름", "봄", "도토리", "하늘", "가을"])
    await page.getByRole("link", { name: /도토리/ }).click()
    await renameProject(page, "도토리", "도토리 수정")
    assert.equal("createdAt" in await project(page, ids[3]), false)
    assert.equal("createdAt" in await project(page, ids[4]), false)
    await returnToList(page)
    await chooseSort(page, "생성 날짜순")
    await expectCardTitles(page, ["여름", "가을", "봄", "도토리 수정", "하늘"])
    assert.equal("createdAt" in await project(page, ids[3]), false)
    assert.equal("createdAt" in await project(page, ids[4]), false)

    await page.setViewportSize({ width: 390, height: 844 })
    await chooseSort(page, "이름순")
    await expectCardTitles(page, ["가을", "도토리 수정", "봄", "여름", "하늘"])
    const trigger = page.getByRole("button", { name: "필터", exact: true })
    const filter = page.getByRole("dialog", { name: "프로젝트 필터", exact: true })
    const search = filter.getByRole("searchbox", { name: "프로젝트 이름", exact: true })
    await trigger.click()
    await expectFullyExposed(search)
    await search.fill("  토리 ")
    await filter.getByRole("button", { name: "확인", exact: true }).click()
    await filter.waitFor({ state: "hidden" })
    await expectCardTitles(page, ["도토리 수정"])

    await trigger.click()
    await expectFullyExposed(search)
    await search.fill("검색 결과 없음")
    await filter.getByRole("button", { name: "확인", exact: true }).click()
    await page.getByText("검색 조건과 일치하는 프로젝트가 없습니다.", { exact: true }).waitFor()
    await page.getByRole("button", { name: "필터 초기화", exact: true }).click()
    await expectCardTitles(page, ["도토리 수정", "여름", "봄", "하늘", "가을"])
    await trigger.and(page.locator(":focus")).waitFor()
  } finally {
    await context.close()
  }
})

for (const layout of [
  { name: "데스크톱", viewport: { width: 1200, height: 760 }, hasTouch: false },
  { name: "모바일", viewport: { width: 390, height: 844 }, hasTouch: true },
]) {
  test(`${layout.name}에서 필터를 확인하기 전 닫으면 적용값을 유지하고 초기화 후 확인하면 전체 목록을 복원한다`, async (t) => {
    await mkdir(temporaryRoot, { recursive: true })
    const profile = await mkdtemp(fileURLToPath(new URL("canvas-list-filter-", temporaryRoot)))
    const context = await chromium.launchPersistentContext(profile, {
      viewport: layout.viewport,
      hasTouch: layout.hasTouch,
    })
    t.after(async () => {
      await context.close()
      await rm(profile, { recursive: true, force: true })
    })

    const page = context.pages()[0]
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    const first = "DUNE 아침"
    const second = "바다"
    const third = "Dune 저녁"
    for (const title of [first, second, third]) {
      await createProject(page)
      await renameProject(page, "제목 없는 프로젝트", title)
      await returnToList(page)
    }
    const recent = [third, second, first]
    const matched = [first, third]
    const trigger = page.getByRole("button", { name: "필터", exact: true })
    const filter = page.getByRole("dialog", { name: "프로젝트 필터", exact: true })
    const search = filter.getByRole("searchbox", { name: "프로젝트 이름", exact: true })
    const sort = filter.getByRole("button", { name: /정렬/ })
    const apply = filter.getByRole("button", { name: "확인", exact: true })
    const reset = filter.getByRole("button", { name: "초기화", exact: true })
    const count = page.getByRole("region", { name: "저장된 프로젝트", exact: true }).getByRole("status")

    const press = (control: Locator) => activate(control, layout.hasTouch)
    await expectCardTitles(page, recent)
    await press(trigger)
    if (layout.hasTouch) await expectFullyExposed(search)
    await search.fill("  dune  ")
    await press(sort)
    await press(page.getByRole("option", { name: "생성 날짜순", exact: true }))
    await press(apply)
    await filter.waitFor({ state: "hidden" })
    await expectCardTitles(page, matched)
    assert.equal(await count.textContent(), `${matched.length}개`)

    await press(trigger)
    assert.equal(await search.inputValue(), "dune")
    await press(reset)
    assert.equal(await search.inputValue(), "")
    await filter.getByRole("button", { name: /최신 업데이트순/ }).waitFor()
    if (layout.hasTouch) {
      await press(filter.getByRole("button", { name: "필터 닫기", exact: true }))
    } else {
      const heading = await page.getByRole("heading", { name: "프로젝트", exact: true }).boundingBox()
      assert.ok(heading)
      await page.mouse.click(heading.x + heading.width / 2, heading.y + heading.height / 2)
    }
    await filter.waitFor({ state: "hidden" })
    await trigger.and(page.locator(":focus")).waitFor()
    await expectCardTitles(page, matched)

    await press(trigger)
    assert.equal(await search.inputValue(), "dune")
    await filter.getByRole("button", { name: /생성 날짜순/ }).waitFor()
    await press(reset)
    await press(apply)
    await filter.waitFor({ state: "hidden" })
    await expectCardTitles(page, recent)
    assert.equal(await count.textContent(), `${recent.length}개`)
  })
}

async function expandSheetFrom(target: Locator, heading: Locator, duringSwipe?: () => Promise<void>) {
  const page = target.page()
  await expectFullyExposed(heading)
  const control = await target.elementHandle()
  await control.waitForElementState("stable")
  const start = await page.waitForFunction(({ control, title }) => {
    const box = control.getBoundingClientRect()
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    if (!control.contains(document.elementFromPoint(x, y))) return
    const { top, height } = title.getBoundingClientRect()
    return { x, y, top, height }
  }, { control, title: await heading.elementHandle() })
  const coordinate = await start.jsonValue()
  assert.ok(coordinate)
  const { x, y, top, height } = coordinate
  await swipeVertically(page, { x, y }, height - y, 12, duringSwipe)
  await page.waitForFunction(({ element, initialTop }) =>
    element.getBoundingClientRect().top < initialTop / 2,
  { element: await heading.elementHandle(), initialTop: top }).catch(async (error: unknown) => {
    const settled = await heading.boundingBox()
    const description = await target.evaluate((element) => element.getAttribute("aria-label") ?? element.textContent ?? "")
    throw new Error(`Unable to expand from ${description} starting at ${y}. Heading top ${top} → ${settled?.y}.`, { cause: error })
  })
}

test("모바일 필터는 입력에 맞게 닫히고 목록 위치와 카드 조작을 복원한다", async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "no-preference" })
  page.setDefaultTimeout(5000)
  await page.goto(origin)

  const title = "아침 사진"
  const otherTitles = ["가을 풍경", "주말 사진", "오후 사진", "저녁 사진"]
  for (const otherTitle of otherTitles) {
    await createProject(page)
    await renameProject(page, "제목 없는 프로젝트", otherTitle)
    await returnToList(page)
  }
  const projectId = await createProject(page)
  await renameProject(page, "제목 없는 프로젝트", title)
  await returnToList(page)
  const recent = [title, ...[...otherTitles].reverse()]
  const query = "사진"
  const matched = recent.filter((name) => name.includes(query))
  await expectCardTitles(page, recent)
  const listUrl = page.url()

  const trigger = page.getByRole("button", { name: "필터", exact: true })
  const filter = page.getByRole("dialog", { name: "프로젝트 필터", exact: true })
  const heading = filter.getByRole("heading", { name: "프로젝트 필터", exact: true })
  const search = filter.getByRole("searchbox", { name: "프로젝트 이름", exact: true })
  const close = filter.getByRole("button", { name: "필터 닫기", exact: true })
  const apply = filter.getByRole("button", { name: "확인", exact: true })
  const focus = page.locator(":focus")
  const listScroll = () => page.evaluate(() => window.scrollY)

  const dismissals = [
    {
      name: "프로젝트 카드 위 오버레이", event: "click", immediate: true, appliesFilter: false,
      dismiss: ({ x, y }: { x: number; y: number }) => page.touchscreen.tap(x, y),
    },
    { name: "닫기 버튼", event: "click", immediate: true, appliesFilter: false, dismiss: () => close.tap() },
    { name: "Escape", event: "keydown", immediate: false, appliesFilter: false, dismiss: () => page.keyboard.press("Escape") },
    { name: "확인", event: "click", immediate: false, appliesFilter: true, dismiss: () => apply.tap() },
  ]
  for (const { name, event, immediate, appliesFilter, dismiss } of dismissals) {
    await t.test(name, async () => {
      await page.goto(listUrl)
      await expectCardTitles(page, recent)
      const triggerBounds = await trigger.boundingBox()
      assert.ok(triggerBounds)
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), Math.floor(triggerBounds.y / 2))
      const scrollTop = await listScroll()
      assert.ok(scrollTop > 0)

      const card = await page.getByRole("link", { name: title, exact: true }).elementHandle()
      const box = await card.boundingBox()
      assert.ok(box)
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      const hitCard = () => card.evaluate((element, { x, y }) => element.contains(document.elementFromPoint(x, y)), point)
      assert.equal(await hitCard(), true)

      await trigger.tap()
      await expectFullyExposed(heading)
      assert.equal(await listScroll(), scrollTop)
      const dialog = await filter.elementHandle()
      const surface = await dialog.boundingBox()
      assert.ok(surface && point.y < surface.y)
      assert.equal(await hitCard(), false)
      await search.fill(query)

      const frame = await page.evaluateHandle(({ card, dialog, heading, search, apply, point, event, immediate }) => {
        const hit = () => document.elementFromPoint(point.x, point.y)
        const backdrop = hit()
        if (!backdrop || dialog.contains(backdrop) || card.contains(backdrop)) {
          throw new Error("필터 오버레이가 프로젝트 카드 위치의 터치 입력을 차단해야 한다")
        }
        const initial = {
          headingTop: heading.getBoundingClientRect().top,
          searchTop: search.getBoundingClientRect().top,
          applyTop: apply.getBoundingClientRect().top,
        }
        const samples: {
          headingTop: number; searchTop: number; applyTop: number;
          sheetRemoved: boolean; backdropRemoved: boolean;
          sheetOnScreen: boolean; cardReceivesInput: boolean; focusInside: boolean;
          searchValue: string; scrollTop: number; url: string;
        }[] = []
        let done = false
        window.addEventListener(event, (input) => {
          if (!input.isTrusted) return
          const sample = () => {
            const bounds = dialog.getBoundingClientRect()
            const onScreen = bounds.height > 0 && bounds.top < window.innerHeight && bounds.bottom > 0
            samples.push({
              headingTop: heading.getBoundingClientRect().top,
              searchTop: search.getBoundingClientRect().top,
              applyTop: apply.getBoundingClientRect().top,
              sheetRemoved: !dialog.isConnected,
              backdropRemoved: !backdrop.isConnected,
              sheetOnScreen: onScreen,
              cardReceivesInput: card.contains(hit()),
              focusInside: dialog.contains(document.activeElement),
              searchValue: (search as HTMLInputElement).value,
              scrollTop: window.scrollY,
              url: location.href,
            })
            done = immediate || !dialog.isConnected || !onScreen
            if (!done) requestAnimationFrame(sample)
          }
          requestAnimationFrame(sample)
        }, { capture: true, once: true })
        return () => ({ initial, samples, done })
      }, {
        card, dialog, heading: await heading.elementHandle(), search: await search.elementHandle(),
        apply: await apply.elementHandle(), point, event, immediate,
      })
      await dismiss(point)
      await page.waitForFunction((read) => read().done, frame)
      const { initial, samples } = await frame.evaluate((read) => read())
      await frame.dispose()
      assert.ok(samples.every((sample) => sample.scrollTop === scrollTop && sample.url === listUrl))
      if (immediate) {
        const first = samples[0]
        assert.ok(first)
        const { sheetRemoved, backdropRemoved, cardReceivesInput } = first
        assert.deepEqual({ sheetRemoved, backdropRemoved, cardReceivesInput },
          { sheetRemoved: true, backdropRemoved: true, cardReceivesInput: true })
      } else {
        const viewport = page.viewportSize()
        assert.ok(viewport)
        const moving = samples.find(({ headingTop, sheetOnScreen }) =>
          sheetOnScreen && headingTop > initial.headingTop && headingTop < viewport.height)
        assert.ok(moving, `${name}: 시트가 화면 안에서 아래로 이동한 프레임이 없다`)
        let previousTop = initial.headingTop
        for (const sample of samples.filter(({ sheetOnScreen }) => sheetOnScreen)) {
          const movement = sample.headingTop - initial.headingTop
          assert.ok(sample.headingTop >= previousTop)
          assert.ok(Math.abs(sample.searchTop - initial.searchTop - movement) < 2)
          assert.ok(Math.abs(sample.applyTop - initial.applyTop - movement) < 2)
          assert.equal(sample.cardReceivesInput, false)
          assert.equal(sample.focusInside, true)
          if (!appliesFilter) assert.equal(sample.searchValue, query)
          previousTop = sample.headingTop
        }
        assert.equal(samples.at(-1)?.sheetOnScreen, false)
      }
      await filter.waitFor({ state: "hidden" })
      await trigger.and(focus).waitFor()
      assert.equal(page.url(), listUrl)
      assert.equal(await listScroll(), scrollTop)
      assert.equal(await hitCard(), true)
      await expectCardTitles(page, appliesFilter ? matched : recent)
      await page.touchscreen.tap(point.x, point.y)
      await page.waitForURL(`${origin}/projects/${projectId}`)
    })
  }
})

test("모바일 필터는 제목과 검색란 주변에서 펼쳐지고 닫히면 목록 조작을 복원한다", async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const viewport = { width: 390, height: 844 }
  const page = await browser.newPage({ viewport, hasTouch: true, reducedMotion: "reduce" })
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  const titles = ["아침 사진", "오후 사진", "저녁 사진", "주말 사진", "휴일 사진"]
  for (const title of titles) {
    await createProject(page)
    await renameProject(page, "제목 없는 프로젝트", title)
    await returnToList(page)
  }
  const recent = [...titles].reverse()
  await expectCardTitles(page, recent)

  const firstCard = page.getByRole("link", { name: recent[0], exact: true, includeHidden: true })
  const trigger = page.getByRole("button", { name: "필터", exact: true })
  const filter = page.getByRole("dialog", { name: "프로젝트 필터", exact: true })
  const heading = filter.getByRole("heading", { name: "프로젝트 필터", exact: true })
  const search = filter.getByRole("searchbox", { name: "프로젝트 이름", exact: true })
  const searchLabel = filter.getByText("프로젝트 이름", { exact: true })
  const focus = page.locator(":focus")

  const card = await firstCard.boundingBox()
  assert.ok(card)
  await trigger.tap()
  await heading.and(focus).waitFor()
  await expectFullyExposed(heading)
  const resting = await heading.boundingBox()
  const searchAtRest = await search.boundingBox()
  assert.ok(resting && searchAtRest && resting.y > viewport.height / 3)

  const backdrop = { x: card.x + card.width / 2, y: (card.y + resting.y) / 2 }
  await swipeVertically(page, backdrop, -backdrop.y / 2, 8)
  assert.equal(await filter.isVisible(), true)
  assert.deepEqual(await firstCard.boundingBox(), card)
  assert.equal(page.url(), origin + "/")

  for (const target of [heading, searchLabel]) {
    await expandSheetFrom(target, heading)
    assert.equal((await search.boundingBox())?.height, searchAtRest.height)
    assert.equal(await search.and(focus).isVisible(), false)

    if (target === heading) {
      await page.keyboard.press("Escape")
      await filter.waitFor({ state: "hidden" })
      await trigger.and(focus).waitFor()
      assert.deepEqual(await firstCard.boundingBox(), card)
      await trigger.tap()
      await heading.and(focus).waitFor()
    }
  }
  const titleHandle = await heading.elementHandle()
  const full = await titleHandle.boundingBox()
  assert.ok(full)
  const dialogHandle = await filter.elementHandle()
  const handleRowPoint = async () => {
    const dialog = await filter.boundingBox()
    const title = await heading.boundingBox()
    assert.ok(dialog && title && dialog.y < title.y)
    return { x: dialog.x + dialog.width * 0.75, y: (dialog.y + title.y) / 2 }
  }
  const handlePoint = await handleRowPoint()
  await page.touchscreen.tap(handlePoint.x, handlePoint.y)
  await titleHandle.waitForElementState("stable")
  assert.equal((await heading.boundingBox())?.y, full.y)
  assert.equal(await filter.isVisible(), true)

  const background = await page.evaluateHandle(({ card, dialog, point, title }) => {
    const samples: { titleTop: number; cardReceivesInput: boolean; url: string }[] = []
    let removed = false
    const sample = () => {
      if (!dialog.isConnected) {
        removed = true
        return
      }
      samples.push({
        titleTop: title.getBoundingClientRect().top,
        cardReceivesInput: card.contains(document.elementFromPoint(point.x, point.y)),
        url: location.href,
      })
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
    return () => ({ samples, removed })
  }, { card: await firstCard.elementHandle(), dialog: dialogHandle, point: backdrop, title: titleHandle })

  await swipeVertically(page, handlePoint, viewport.height - full.y - full.height, 16)
  await page.waitForFunction(({ dialog, title, initialTop }) => {
    if (!dialog.isConnected) return true
    return title.getBoundingClientRect().top >= initialTop - 1
  }, { dialog: dialogHandle, title: titleHandle, initialTop: resting.y })
  if (await filter.isVisible()) await titleHandle.waitForElementState("stable")
  const lowered = await titleHandle.boundingBox()
  if (lowered && lowered.y < viewport.height - lowered.height) {
    await swipeVertically(page, await handleRowPoint(), viewport.height - lowered.y - lowered.height, 10)
  }
  await filter.waitFor({ state: "hidden" })
  await page.waitForFunction((read) => read().removed, background)
  const { samples } = await background.evaluate((read) => read())
  await background.dispose()
  assert.ok(samples.some(({ titleTop }) => titleTop > full.y))
  assert.ok(samples.every(({ cardReceivesInput, url }) => !cardReceivesInput && url === origin + "/"))
  await trigger.and(focus).waitFor()
  assert.deepEqual(await firstCard.boundingBox(), card)
  await expectCardTitles(page, recent)
  await swipeVertically(page, backdrop, -backdrop.y / 2, 8)
  await page.waitForFunction(({ element, top }) =>
    element.getBoundingClientRect().top < top, { element: await firstCard.elementHandle(), top: card.y })
})

async function setKeyboardOcclusion(page: Page, occlusion: number) {
  await page.evaluate((occludedHeight) => {
    const viewport = window.visualViewport
    if (!viewport) throw new Error("보이는 화면 영역을 확인할 수 없습니다.")
    Reflect.deleteProperty(viewport, "height")
    if (occludedHeight > 0) {
      Object.defineProperty(viewport, "height", { configurable: true, value: viewport.height - occludedHeight })
    }
    viewport.dispatchEvent(new Event("resize"))
  }, occlusion)
}

function isFullyExposed(element: Element) {
  const viewport = window.visualViewport
  if (!viewport) return false
  const box = element.getBoundingClientRect()
  const x = box.x + box.width / 2
  return box.top >= viewport.offsetTop && box.bottom <= viewport.offsetTop + viewport.height &&
    [box.top + 1, box.bottom - 1].every((y) => element.contains(document.elementFromPoint(x, y)))
}

async function expectFullyExposed(target: Locator) {
  const control = await target.elementHandle()
  await target.page().waitForFunction(isFullyExposed, control)
  await control.waitForElementState("stable")
}

test("글자를 두 배로 키운 짧은 모바일 화면에서 키보드로 필터 확인과 ZIP 취소를 실행한다", async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 320, height: 300 }, hasTouch: true })
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%" })
  const focus = page.locator(":focus")

  async function tabTo(button: Locator) {
    const focusedButton = button.and(focus)
    for (let step = 0; step < 16 && !(await focusedButton.count()); step += 1) {
      await page.keyboard.press("Tab")
    }
    await focusedButton.waitFor()
    await expectFullyExposed(focusedButton)
  }

  const filterTrigger = page.getByRole("button", { name: "필터", exact: true })
  const filter = page.getByRole("dialog", { name: "프로젝트 필터", exact: true })
  await tabTo(filterTrigger)
  await page.keyboard.press("Enter")
  await tabTo(filter.getByRole("button", { name: "확인", exact: true }))
  await page.keyboard.press("Enter")
  await filter.waitFor({ state: "hidden" })
  await filterTrigger.and(focus).waitFor()

  const importTrigger = page.getByRole("button", { name: "ZIP 불러오기", exact: true })
  const archive = page.getByRole("dialog", { name: "프로젝트 불러오기", exact: true })
  await tabTo(importTrigger)
  const chooser = page.waitForEvent("filechooser")
  await page.keyboard.press("Enter")
  await (await chooser).setFiles({
    name: "invalid.zip", mimeType: "application/zip", buffer: Buffer.from("invalid ZIP"),
  })
  await archive.getByRole("alert").waitFor()
  await tabTo(archive.getByRole("button", { name: "ZIP 파일 다시 선택", exact: true }))
  await tabTo(archive.getByRole("button", { name: "취소", exact: true }))
  await page.keyboard.press("Enter")
  await archive.waitFor({ state: "hidden" })
  await importTrigger.and(focus).waitFor()
  assert.equal(page.url(), origin + "/")
  assert.equal(await page.evaluate(() => window.scrollY), 0)
})

test("모바일 필터는 기본 높이와 펼친 높이에서 화면 키보드 위로 검색란과 확인을 표시한다", async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" })
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  const titles = ["오후 사진", "저녁 사진"]
  for (const title of titles) {
    await createProject(page)
    await renameProject(page, "제목 없는 프로젝트", title)
    await returnToList(page)
  }
  const trigger = page.getByRole("button", { name: "필터", exact: true })
  const filter = page.getByRole("dialog", { name: "프로젝트 필터", exact: true })
  const heading = filter.getByRole("heading", { name: "프로젝트 필터", exact: true })
  const search = filter.getByRole("searchbox", { name: "프로젝트 이름", exact: true })
  const sort = filter.getByRole("button", { name: /정렬/ })
  const reset = filter.getByRole("button", { name: "초기화", exact: true })
  const apply = filter.getByRole("button", { name: "확인", exact: true })
  const close = filter.getByRole("button", { name: "필터 닫기", exact: true })
  const focus = page.locator(":focus")

  for (const expanded of [false, true]) {
    await trigger.tap()
    await heading.and(focus).waitFor()
    assert.equal(await search.inputValue(), "")
    if (expanded) await expandSheetFrom(heading, heading)
    await expectFullyExposed(search)
    await search.tap()
    await search.and(focus).waitFor()
    await page.keyboard.type("오")
    const titleBeforeKeyboard = await heading.boundingBox()
    assert.ok(titleBeforeKeyboard)
    const documentScroll = await page.evaluate(() => document.scrollingElement?.scrollTop)
    await setKeyboardOcclusion(page, expanded ? 312 : 155)
    try {
      await expectFullyExposed(search)
      assert.equal((await heading.boundingBox())?.y, titleBeforeKeyboard.y)
      assert.equal(await page.evaluate(() => document.scrollingElement?.scrollTop), documentScroll)
      await search.and(focus).waitFor()
      await page.keyboard.type("후")
      assert.equal(await search.inputValue(), "오후")
      if (expanded) {
        for (const control of [sort, reset, apply]) {
          await page.keyboard.press("Tab")
          await control.and(focus).waitFor()
        }
        await expectFullyExposed(apply)
      }
    } finally {
      await setKeyboardOcclusion(page, 0)
    }
    assert.equal((await heading.boundingBox())?.y, titleBeforeKeyboard.y)
    assert.equal(await page.evaluate(() => document.scrollingElement?.scrollTop), documentScroll)

    if (expanded) {
      await page.keyboard.press("Enter")
    } else {
      await search.and(focus).waitFor()
      assert.equal(await search.inputValue(), "오후")
      await close.tap()
    }
    await filter.waitFor({ state: "hidden" })
    await trigger.and(focus).waitFor()
    await expectCardTitles(page, expanded ? [titles[0]] : [...titles].reverse())
  }
})

test("upload commits a millisecond timestamp for each image placement", async (t) => {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-list-upload-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  const context = await chromium.launchPersistentContext(profile, { viewport: { width: 1440, height: 900 } })
  try {
    const page = context.pages()[0]
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    const projectId = await createProject(page)
    const before = Date.now()
    await upload(page, [
      { name: "red.png", color: [220, 30, 40] },
      { name: "green.png", color: [30, 180, 60] },
    ])
    await waitForPlacements(page, projectId, 2)
    const saved = (await placements(page)).filter((placement) => placement.projectId === projectId)
    assert.deepEqual(saved.map(({ zIndex }) => zIndex).sort(), [0, 1])
    assert.ok(saved.every(({ updatedAt }) => Number.isSafeInteger(updatedAt) && updatedAt! >= before && updatedAt! <= Date.now()))
  } finally {
    await context.close()
  }
})

test("image quality and geometry saves update that image timestamp", async (t) => {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-list-edits-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  const context = await chromium.launchPersistentContext(profile, { viewport: { width: 1440, height: 900 } })
  try {
    const page = context.pages()[0]
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    const projectId = await createProject(page)
    await upload(page, [{ name: "edit.png", color: [80, 120, 160] }])
    await waitForPlacements(page, projectId, 1)
    const initial = (await placements(page)).find(({ projectId: id }) => id === projectId)
    assert.ok(initial)
    await openInspector(page, [80, 120, 160])

    const beforeQuality = Date.now()
    const quality = page.getByRole("slider", { name: "이미지별 JPG 품질", exact: true })
    await quality.focus()
    await quality.press("ArrowLeft")
    const qualitySaved = await waitForSavedValue(page, initial.id, "quality", 99)
    assert.ok(Number.isSafeInteger(qualitySaved.updatedAt))
    assert.ok(qualitySaved.updatedAt! >= beforeQuality)

    const beforeGeometry = Date.now()
    const width = page.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
    await width.fill("90")
    await width.press("Enter")
    const geometrySaved = await waitForSavedValue(page, initial.id, "width", 90)
    assert.ok(Number.isSafeInteger(geometrySaved.updatedAt))
    assert.ok(geometrySaved.updatedAt! >= beforeGeometry)
    assert.ok(geometrySaved.updatedAt! > qualitySaved.updatedAt!)
  } finally {
    await context.close()
  }
})

for (const touch of [false, true]) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const surface = touch ? "모바일" : "데스크톱"

  test(`${surface} ZIP 읽기와 미리보기 준비 중 프로젝트 카드 위치를 눌러도 불러오기를 유지한다`, async (t) => {
    const browser = await chromium.launch()
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport, hasTouch: touch })
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    await createProject(page)
    await upload(page, [{ name: "source.png", color: [50, 120, 170] }])
    const archive = await downloadArchive(page)
    await returnToList(page)
    const outside = await projectCardPoint(page)
    const open = page.getByRole("button", { name: "ZIP 불러오기", exact: true })
    const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기", exact: true })
    const filename = dialog.getByText(archive.name, { exact: true })
    const preview = dialog.getByRole("img", { name: "프로젝트 캔버스 미리보기", exact: true })
    const cancel = dialog.getByRole("button", { name: "취소", exact: true })

    for (const [message, hold] of [
      ["파일을 확인하는 중입니다.", () => holdArchiveRead(page, archive.name)],
      ["미리보기를 준비하는 중입니다.", () => holdArchivePreview(page)],
    ] as const) {
      await t.test(message, async () => {
        const release = await hold()
        try {
          await chooseImportFile(open, archive, touch)
          const status = dialog.getByRole("status").filter({ hasText: message })
          await expectFullyExposed(status)
          await activateOutside(page, dialog, outside, touch)
          assert.equal(await status.isVisible(), true)
          assert.equal(await filename.isVisible(), true)
        } finally {
          await release.evaluate((unlock) => unlock())
          await release.dispose()
          if (await dialog.isVisible()) {
            await preview.waitFor()
            await activate(cancel, touch)
            await dialog.waitFor({ state: "hidden" })
          }
        }
      })
    }
  })

  test(`${surface} ZIP 검증 오류를 확인하고 아이콘으로 정상 파일을 선택한다`, async (t) => {
    const browser = await chromium.launch()
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport, hasTouch: touch })
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    await createProject(page)
    const color: Color = [50, 120, 170]
    const [original] = await imageFiles(page, [{ name: "source.png", color }])
    await upload(page, [{ name: original.name, color }])
    const archive = await downloadArchive(page)
    await returnToList(page)
    const outside = await projectCardPoint(page)
    const open = page.getByRole("button", { name: "ZIP 불러오기", exact: true })
    const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기", exact: true })
    const chooseAgain = dialog.getByRole("button", { name: "ZIP 파일 다시 선택", exact: true })
    const preview = dialog.getByRole("img", { name: "프로젝트 캔버스 미리보기", exact: true })

    const [invalid, ...otherErrors] = await archiveErrors(original.buffer)
    await chooseImportFile(open, { ...invalid, mimeType: archive.mimeType }, touch)
    const error = dialog.getByRole("alert").filter({ hasText: invalid.reason })
    await expectFullyExposed(error)
    await expectFullyExposed(dialog.getByText(invalid.name, { exact: true }))
    await t.test("오류 상태에서 바깥 입력으로 닫힌다", async () => {
      await activateOutside(page, dialog, outside, touch)
      await dialog.waitFor({ state: "hidden" })
      await open.and(page.locator(":focus")).waitFor()
    })
    if (!(await dialog.isVisible())) await chooseImportFile(open, { ...invalid, mimeType: archive.mimeType }, touch)
    for (const file of otherErrors) {
      await chooseImportFile(chooseAgain, { ...file, mimeType: archive.mimeType }, touch)
      await expectFullyExposed(dialog.getByText(file.name, { exact: true }))
      await expectFullyExposed(dialog.getByRole("alert").filter({ hasText: file.reason }))
    }
    await t.test("파일 다시 선택 버튼에는 아이콘만 표시한다", async () => {
      await expectIconOnly(chooseAgain)
    })
    await chooseImportFile(chooseAgain, archive, touch)
    await expectFullyExposed(dialog.getByText(archive.name, { exact: true }))
    await preview.waitFor()
    assert.equal(await dialog.getByRole("alert").count(), 0)
  })
}

for (const touch of [false, true]) test(`${touch ? "모바일" : "데스크톱"} ZIP 불러오기 취소와 저장 실패 뒤 기존 프로젝트를 보존하고 같은 파일을 복원한다`, async (t) => {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-list-import-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const context = await chromium.launchPersistentContext(profile, { viewport, hasTouch: touch })
  try {
    const page = context.pages()[0]
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    await createProject(page)
    const existing = page.url()
    const color: Color = [50, 120, 170]
    await upload(page, [{ name: "original.png", color }])
    const archive = await downloadArchive(page)
    await returnToList(page)
    const outside = await projectCardPoint(page)

    const open = page.getByRole("button", { name: "ZIP 불러오기", exact: true })
    const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기" })
    const confirm = dialog.getByRole("button", { name: "불러오기", exact: true })
    const retry = dialog.getByRole("button", { name: "프로젝트 저장 다시 시도", exact: true })
    const cancel = dialog.getByRole("button", { name: "취소", exact: true })
    const close = dialog.getByRole("button", { name: "프로젝트 불러오기 닫기", exact: true })
    const preview = dialog.getByRole("img", { name: "프로젝트 캔버스 미리보기" })
    async function chooseArchive() {
      await chooseImportFile(open, archive, touch)
      await dialog.getByText(archive.name, { exact: true }).waitFor()
      await preview.waitFor()
    }

    await chooseArchive()
    await activate(cancel, touch)
    await dialog.waitFor({ state: "hidden" })
    await open.and(page.locator(":focus")).waitFor()
    const cards = page.getByRole("link", { name: /제목 없는 프로젝트/ })
    assert.deepEqual(await cards.evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href)), [existing])

    const interrupted = await page.evaluateHandle(() => {
      const result = { projectId: "" }
      const add = IDBObjectStore.prototype.add
      IDBObjectStore.prototype.add = function (value: unknown, key?: IDBValidKey) {
        const request = add.call(this, value, key)
        if (this.name === "assets" && value && typeof value === "object" &&
          "projectId" in value && typeof value.projectId === "string") {
          result.projectId = value.projectId
          IDBObjectStore.prototype.add = add
          request.addEventListener("success", () => this.transaction.abort(), { once: true })
        }
        return request
      }
      return result
    })
    await chooseArchive()
    if (touch) await expectFullyExposed(confirm)
    const beforeFailure = await dialog.boundingBox()
    assert.ok(beforeFailure)
    await activate(confirm, touch)
    await expectFullyExposed(dialog.getByRole("alert").filter({ hasText: "프로젝트를 저장하지 못했습니다." }))
    if (touch) {
      const afterFailure = await dialog.boundingBox()
      assert.ok(afterFailure && Math.abs(afterFailure.y - beforeFailure.y) <= 1,
        "저장 실패를 표시해도 시트 높이 위치를 유지해야 한다")
    }
    await expectFullyExposed(dialog.getByText(archive.name, { exact: true }))
    await preview.waitFor()
    assert.equal(await retry.isEnabled(), true)
    await t.test("저장 재시도 버튼에는 아이콘만 표시한다", async () => {
      await expectIconOnly(retry)
    })
    const { projectId } = await interrupted.jsonValue()
    assert.ok(projectId)

    const observer = await context.newPage()
    await observer.goto(`${origin}/projects/${projectId}`)
    await observer.getByRole("heading", { name: "프로젝트를 찾을 수 없습니다." }).waitFor()
    await observer.goto(existing)
    await imagePoint(observer, color)
    await returnToList(observer)
    assert.equal(await observer.getByRole("link", { name: /제목 없는 프로젝트/ }).count(), 1)

    let chooserOpened = false
    page.once("filechooser", () => { chooserOpened = true })
    const writeLock = await holdProjectWrites(page)
    try {
      const beforeSaving = await dialog.boundingBox()
      assert.ok(beforeSaving)
      await activate(retry, touch)
      const saving = dialog.getByRole("status").filter({ hasText: "프로젝트를 저장하는 중입니다." })
      await expectFullyExposed(saving)
      const afterSaving = await dialog.boundingBox()
      assert.ok(afterSaving && Math.abs(afterSaving.y - beforeSaving.y) <= 1, "저장을 시작해도 시트 높이 위치를 유지해야 한다")
      await activateOutside(page, dialog, outside, touch)
      for (const control of [close, cancel, confirm]) assert.equal(await control.isEnabled(), false)
      await page.keyboard.press("Escape")
      assert.equal(await saving.isVisible(), true)
      assert.equal(await dialog.getByText(archive.name, { exact: true }).isVisible(), true)
      assert.equal(page.url(), origin + "/")
    } finally {
      await writeLock.evaluate((release) => release())
      await writeLock.dispose()
    }
    await page.waitForURL("**/projects/*")
    assert.equal(chooserOpened, false)
    const restored = page.url()
    assert.notEqual(restored, existing)
    await imagePoint(page, color)
    const otherCards = observer.getByRole("link", { name: /제목 없는 프로젝트/ })
    const restoredDestination = new URL(restored).pathname
    await otherCards.and(observer.locator(`[href="${restoredDestination}"]`)).waitFor()
    assert.deepEqual(new Set(await otherCards.evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href))),
      new Set([existing, restored]))
    await returnToList(page)
    assert.deepEqual(new Set(await cards.evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href))),
      new Set([existing, restored]))
  } finally {
    await context.close()
  }
})

test("모바일 ZIP 불러오기는 파일명과 미리보기에서 펼쳐지고 스냅 위치가 바뀌어도 저장을 계속한다", async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const viewport = { width: 390, height: 844 }
  const page = await browser.newPage({ viewport, hasTouch: true })
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  const original = await createProject(page)
  const images: Image[] = [
    { name: "original.png", color: [50, 120, 170] },
    { name: "reference.png", color: [180, 60, 100] },
  ]
  await upload(page, images)
  await imagePoint(page, images[0].color)
  const downloaded = await downloadArchive(page)
  const archive = { ...downloaded, name: `${"현장 사진 ".repeat(12)}${downloaded.name}` }
  await returnToList(page)
  const listUrl = page.url()
  const cardPoint = await projectCardPoint(page)
  const card = await page.getByRole("link", { name: /제목 없는 프로젝트/ }).elementHandle()

  const open = page.getByRole("button", { name: "ZIP 불러오기", exact: true })
  const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기", exact: true })
  const heading = dialog.getByRole("heading", { name: "프로젝트 불러오기", exact: true })
  const filename = dialog.getByText(archive.name, { exact: true })
  const preview = dialog.getByRole("img", { name: "프로젝트 캔버스 미리보기" })
  const close = dialog.getByRole("button", { name: "프로젝트 불러오기 닫기", exact: true })
  const cancel = dialog.getByRole("button", { name: "취소", exact: true })
  const confirm = dialog.getByRole("button", { name: "불러오기", exact: true })
  const focus = page.locator(":focus")
  async function chooseArchive() {
    const chooser = page.waitForEvent("filechooser")
    await open.tap()
    await (await chooser).setFiles(archive)
    await filename.waitFor()
    await preview.waitFor()
    await (await heading.elementHandle()).waitForElementState("stable")
  }

  for (const [target, dismiss] of [[filename, close], [preview, cancel]]) {
    await chooseArchive()
    const initialPreview = await preview.boundingBox()
    assert.ok(initialPreview)
    await expandSheetFrom(target, heading)
    await filename.waitFor()
    const expandedPreview = await preview.boundingBox()
    assert.ok(expandedPreview)
    assert.ok(Math.abs(expandedPreview.width - initialPreview.width) <= 1)
    assert.ok(Math.abs(expandedPreview.height - initialPreview.height) <= 1)
    await expectFullyExposed(dismiss)
    const button = await dismiss.boundingBox()
    assert.ok(button)
    await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2)
    await dialog.waitFor({ state: "hidden" })
    await open.and(focus).waitFor()
  }

  await chooseArchive()
  const title = await heading.elementHandle()
  const resting = await title.boundingBox()
  assert.ok(resting && resting.y > viewport.height / 3)
  const writeLock = await holdProjectWrites(page)
  let dismissal: JSHandle<() => {
    samples: {
      titleTop: number; sheetConnected: boolean; sheetOnScreen: boolean; filenamePresent: boolean;
      cardReceivesInput: boolean; url: string;
    }[];
    removed: boolean;
  }> | undefined
  try {
    await confirm.tap()
    const saving = dialog.getByRole("status").filter({ hasText: "프로젝트를 저장하는 중입니다." })
    await saving.waitFor()
    const previewAtRest = await preview.boundingBox()
    assert.ok(previewAtRest)
    await expandSheetFrom(filename, heading, async () => {
      const [middle, image, notice] = await Promise.all([
        title.boundingBox(), preview.boundingBox(), saving.boundingBox(),
      ])
      assert.ok(middle && image && notice)
      assert.ok(middle.y > resting.y / 4 && middle.y < resting.y)
      assert.equal(image.width, previewAtRest.width)
      assert.equal(image.height, previewAtRest.height)
      assert.ok(notice.y > middle.y && notice.y + notice.height < viewport.height)
      assert.equal(await saving.evaluate(isFullyExposed), true, "스와이프 중 저장 진행 안내 전체가 표시되어야 한다")
      for (const control of [filename, preview, cancel, confirm]) {
        assert.equal(await control.evaluate(isFullyExposed), true, `${control} 전체가 표시되어야 한다`)
      }
    })
    await title.waitForElementState("stable")
    assert.equal(await filename.isVisible(), true)
    assert.equal(await saving.isVisible(), true)

    const expanded = await title.boundingBox()
    assert.ok(expanded)
    await swipeVerticallyFrom(heading, viewport.height - expanded.y - expanded.height, 16)
    const waitAtRest = async () => {
      await page.waitForFunction(({ element, top }) =>
        Math.abs(element.getBoundingClientRect().top - top) <= 1, { element: title, top: resting.y })
      await title.waitForElementState("stable")
    }
    await waitAtRest()
    assert.equal(await filename.isVisible(), true)
    assert.equal(await saving.isVisible(), true)

    for (const control of [close, cancel, confirm]) {
      assert.equal(await control.isEnabled(), false)
      const bounds = await control.boundingBox()
      assert.ok(bounds)
      await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
      assert.equal(await saving.isVisible(), true)
    }
    await page.touchscreen.tap(viewport.width / 2, resting.y / 2)
    assert.equal(await saving.isVisible(), true)
    await swipeVerticallyFrom(heading, viewport.height - resting.y - resting.height, 12)
    await waitAtRest()
    assert.equal(await saving.isVisible(), true)
    await page.keyboard.press("Escape")
    assert.equal(await saving.isVisible(), true)
    assert.equal(await filename.isVisible(), true)
    assert.equal(page.url(), listUrl)
    dismissal = await page.evaluateHandle(({ dialog, title, filename, card, point, expectedName }) => {
      const samples: {
        titleTop: number; sheetConnected: boolean; sheetOnScreen: boolean; filenamePresent: boolean;
        cardReceivesInput: boolean; url: string;
      }[] = []
      let removed = false
      const sample = () => {
        const bounds = dialog.getBoundingClientRect()
        const sheetOnScreen = dialog.isConnected && bounds.height > 0 &&
          bounds.top < window.innerHeight && bounds.bottom > 0
        samples.push({
          titleTop: title.getBoundingClientRect().top,
          sheetConnected: dialog.isConnected,
          sheetOnScreen,
          filenamePresent: filename.isConnected && dialog.contains(filename) && filename.textContent?.trim() === expectedName,
          cardReceivesInput: card.contains(document.elementFromPoint(point.x, point.y)),
          url: location.href,
        })
        removed = !dialog.isConnected
        if (!removed) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
      return () => ({ samples, removed })
    }, {
      dialog: await dialog.elementHandle(), title, filename: await filename.elementHandle(), card, point: cardPoint,
      expectedName: archive.name,
    })
  } finally {
    await writeLock.evaluate((release) => release())
    await writeLock.dispose()
  }
  assert.ok(dismissal)
  try {
    await page.waitForURL("**/projects/*")
    await page.waitForFunction((read) => read().removed, dismissal)
    const { samples } = await dismissal.evaluate((read) => read())
    assert.ok(samples.some(({ titleTop, sheetOnScreen }) =>
      sheetOnScreen && titleTop > resting.y && titleTop < viewport.height),
    "ZIP 시트가 파일 저장 뒤 화면 안에서 아래로 이동한 프레임이 없다")
    assert.ok(samples.every(({ sheetOnScreen, filenamePresent, url }) =>
      !sheetOnScreen || (filenamePresent && url === listUrl)))
    assert.ok(samples.every(({ cardReceivesInput, sheetConnected }) =>
      !sheetConnected || !cardReceivesInput))
  } finally {
    await dismissal.dispose()
  }

  const restored = new URL(page.url()).pathname.split("/").at(-1) ?? ""
  assert.notEqual(restored, original)
  for (const { color } of images) await imagePoint(page, color)
  assert.deepEqual(new Set((await projects(page)).map(({ id }) => id)), new Set([original, restored]))
})

async function holdCardPreviewResponse(page: Page, placementId: string) {
  return page.evaluateHandle((targetId) => {
    const postMessage = Worker.prototype.postMessage
    const addEventListener = Worker.prototype.addEventListener
    const delayed = new WeakSet<Worker>()
    const responses: (() => void)[] = []
    type PreviewMessage = { request?: { images?: readonly { id: string }[] } }
    Worker.prototype.postMessage = function (
      this: Worker, ...args: [message: PreviewMessage, options?: StructuredSerializeOptions | Transferable[]]
    ) {
      const [message] = args
      if (message?.request?.images?.some(({ id }) => id === targetId)) delayed.add(this)
      Reflect.apply(postMessage, this, args)
    }
    Worker.prototype.addEventListener = function (
      this: Worker, type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions | boolean,
    ) {
      if (type !== "message") {
        addEventListener.call(this, type, listener, options)
        return
      }
      addEventListener.call(this, type, (event: Event) => {
        const deliver = () => {
          if (typeof listener === "function") listener.call(this, event)
          else listener.handleEvent(event)
        }
        if (delayed.has(this)) responses.push(deliver)
        else deliver()
      }, options)
    }
    const restore = () => {
      Worker.prototype.postMessage = postMessage
      Worker.prototype.addEventListener = addEventListener
    }
    return {
      captured: () => responses.length > 0,
      release: () => {
        restore()
        for (const reply of responses.splice(0)) reply()
      },
      restore,
    }
  }, placementId)
}

test("프로젝트 카드 미리보기는 카드별로 완료하거나 기한이 지나면 오류를 표시한다", async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())

  const previewDeadline = 15_000
  const readyTitle = "정상 캔버스"
  const delayedTitle = "지연된 캔버스"
  const readyColor: Color = [30, 180, 60]
  const delayedColor: Color = [35, 70, 220]

  for (const outcome of ["지연 응답 수신", "응답 기한 초과"] as const) {
    await t.test(outcome, async () => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
      try {
        page.setDefaultTimeout(5000)
        const expires = outcome === "응답 기한 초과"
        if (expires) await page.clock.install()
        await page.goto(origin)

        const readyId = await createProject(page)
        await renameProject(page, "제목 없는 프로젝트", readyTitle)
        await upload(page, [{ name: "green.png", color: readyColor }])
        await waitForPlacements(page, readyId, 1)
        await returnToList(page)

        const delayedId = await createProject(page)
        await renameProject(page, "제목 없는 프로젝트", delayedTitle)
        await upload(page, [{ name: "blue.png", color: delayedColor }])
        await waitForPlacements(page, delayedId, 1)
        const placement = (await placements(page)).find(({ projectId }) => projectId === delayedId)
        assert.ok(placement)

        const response = await holdCardPreviewResponse(page, placement.id)
        try {
          if (expires) await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60_000))
          await returnToList(page)
          const ready = page.getByRole("link", { name: readyTitle, exact: true })
          const delayed = page.getByRole("link", { name: delayedTitle, exact: true })
          const progress = delayed.getByRole("progressbar", { name: "미리보기를 불러오는 중입니다.", exact: true })
          const error = delayed.getByRole("img", { name: "미리보기를 불러오지 못했습니다.", exact: true })
          const editorUrl = `${origin}/projects/${delayedId}`
          await progress.waitFor()
          await (await page.waitForFunction((state) => state.captured(), response)).dispose()
          await expectCanvasPreview(ready, [readyColor])
          assert.equal(await progress.isVisible(), true)
          const pending = await delayed.boundingBox()
          assert.ok(pending)

          if (expires) {
            await page.clock.fastForward(previewDeadline - 1)
            assert.equal(await progress.isVisible(), true)
            assert.equal(await error.count(), 0)
            await page.clock.fastForward(1)
            await error.waitFor()
            await progress.waitFor({ state: "hidden" })
          } else {
            const [editor] = await Promise.all([
              page.context().waitForEvent("page"),
              delayed.click({ modifiers: ["ControlOrMeta"] }),
            ])
            await editor.waitForURL(editorUrl)
            await editor.getByRole("heading", { name: delayedTitle, exact: true }).waitFor()
            await editor.close()

            await response.evaluate((state) => state.release())
            await expectCanvasPreview(delayed, [delayedColor])
            await progress.waitFor({ state: "hidden" })
          }

          await expectCanvasPreview(ready, [readyColor])
          const finished = await delayed.boundingBox()
          assert.ok(finished)
          assert.ok(Math.abs(finished.height - pending.height) < 1)
          await delayed.click()
          await page.waitForURL(editorUrl)
          await page.getByRole("heading", { name: delayedTitle, exact: true }).waitFor()
        } finally {
          await response.evaluate((state) => state.restore())
          await response.dispose()
        }
      } finally {
        await page.close()
      }
    })
  }
})

test("desktop and mobile project cards keep equal heights and show one canvas composition", async (t) => {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-list-cards-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  const context = await chromium.launchPersistentContext(profile, { viewport: { width: 1440, height: 900 } })
  try {
    const page = context.pages()[0]
    page.setDefaultTimeout(5000)
    await page.goto(origin)
    const firstTitle = "이미지 배치 연습"
    const secondTitle = "비어 있는 캔버스의 여러 줄 프로젝트 제목"
    const firstId = await createProject(page)
    await renameProject(page, "제목 없는 프로젝트", firstTitle)
    const firstCard = page.getByRole("link", { name: firstTitle, exact: true })
    const secondCard = page.getByRole("link", { name: secondTitle, exact: true })
    const red: Color = [220, 30, 40]
    const green: Color = [30, 180, 60]
    const blue: Color = [35, 70, 220]
    const purple: Color = [140, 50, 190]
    await upload(page, [{ name: "red.png", color: red }])
    await waitForPlacements(page, firstId, 1)
    await returnToList(page)
    await expectCanvasPreview(firstCard, [red])
    await expectCardDescription(firstCard, firstTitle)
    await firstCard.click()
    await upload(page, [{ name: "green.png", color: green }])
    await waitForPlacements(page, firstId, 2)
    await returnToList(page)
    await expectCanvasPreview(firstCard, [green, red])
    await expectCardDescription(firstCard, firstTitle)
    await page.setViewportSize({ width: 390, height: 844 })
    await expectCanvasPreview(firstCard, [green, red], [], "mobile")
    await page.setViewportSize({ width: 1440, height: 900 })
    await firstCard.click()
    await upload(page, [{ name: "blue.png", color: blue }])
    await waitForPlacements(page, firstId, 3)
    await returnToList(page)
    await expectCanvasPreview(firstCard, [blue, green, red])
    await expectCardDescription(firstCard, firstTitle)
    await createProject(page)
    await renameProject(page, "제목 없는 프로젝트", secondTitle)
    await returnToList(page)
    await secondCard.getByRole("img", { name: "이미지 없음" }).waitFor()
    assert.equal(await secondCard.locator("img").count(), 0)
    await expectCardDescription(secondCard, secondTitle)
    await expectMatchingCardHeights(firstCard, secondCard)

    await expectCardTitles(page, [secondTitle, firstTitle])
    await makeBackmostImageMostRecentlyEdited(page, firstId)
    await page.reload()
    await expectCardTitles(page, [secondTitle, firstTitle])
    await firstCard.click()
    await upload(page, [{ name: "purple.png", color: purple }])
    await waitForPlacements(page, firstId, 4)
    await makeBackmostImageMostRecentlyEdited(page, firstId)
    await returnToList(page)

    await expectCardTitles(page, [firstTitle, secondTitle])
    const colors = [purple, blue, green, red]
    await expectCanvasPreview(firstCard, colors)
    await expectCardDescription(firstCard, firstTitle)
    await expectMatchingCardHeights(firstCard, secondCard)
    assert.equal(await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).isVisible(), true)

    await page.setViewportSize({ width: 390, height: 844 })
    await expectCanvasPreview(firstCard, colors, [], "mobile")
    await expectCardDescription(firstCard, firstTitle)
    await expectMatchingCardHeights(firstCard, secondCard)
    assert.equal(await page.getByRole("button", { name: "새 프로젝트", exact: true }).isVisible(), true)
    assert.equal(await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).isVisible(), true)
    await expectCardTitles(page, [firstTitle, secondTitle])

    await page.setViewportSize({ width: 1440, height: 900 })
    await firstCard.click()
    const extraImages = Array.from({ length: 4 }, (_, index) => ({
      name: `reference-${index}.png`,
      color: [100 + index * 10, 125, 95] satisfies Color,
    }))
    await upload(page, extraImages)
    await waitForPlacements(page, firstId, 8)
    await returnToList(page)
    const visibleColors = [purple, ...extraImages.map(({ color }) => color)]
    const coveredColors = [blue, green, red]
    await expectCanvasPreview(firstCard, visibleColors, coveredColors)
    await expectCardDescription(firstCard, firstTitle)
    await expectMatchingCardHeights(firstCard, secondCard)
    await page.setViewportSize({ width: 390, height: 844 })
    await expectCanvasPreview(firstCard, visibleColors, coveredColors, "mobile")
    await expectCardDescription(firstCard, firstTitle)
    await expectMatchingCardHeights(firstCard, secondCard)
    await firstCard.click()
    await waitForPlacements(page, firstId, 8)
    const exportTrigger = page.getByRole("button", { name: "이미지 내보내기", exact: true })
    await exportTrigger.click()
    const exportPanel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
    const exportHeading = exportPanel.getByRole("heading", { name: "이미지 내보내기", exact: true })
    await expandSheetFrom(exportHeading, exportHeading)
    await exportPanel.getByRole("button", { name: "미리보기 초기화", exact: true }).and(page.locator(":enabled")).waitFor()
    await exportPanel.getByText("SVG", { exact: true }).click()
    await exportPanel.getByRole("radio", { name: "SVG", exact: true, checked: true }).waitFor()
    const save = exportPanel.getByRole("button", { name: "이미지 저장", exact: true }).and(page.locator(":enabled"))
    await save.waitFor()
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      save.press("Enter"),
    ])
    assert.match(download.suggestedFilename(), /\.nwlee\.svg$/)
    const chunks: Buffer[] = []
    for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
    const imageCount = await page.evaluate((source) => (
      new DOMParser().parseFromString(source, "image/svg+xml").querySelectorAll("image").length
    ), Buffer.concat(chunks).toString())
    assert.equal(imageCount, 8)
    await exportPanel.waitFor({ state: "detached" })
    await exportTrigger.and(page.locator(":focus")).waitFor()
    const archive = await downloadArchive(page)
    await returnToList(page)
    const chooser = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).click()
    await (await chooser).setFiles(archive)
    const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기" })
    await dialog.getByText(archive.name, { exact: true }).waitFor()
    await dialog.getByRole("img", { name: "프로젝트 캔버스 미리보기" }).waitFor()
    const confirm = dialog.getByRole("button", { name: "불러오기", exact: true })
    await expectFullyExposed(confirm)
    await confirm.click()
    await page.waitForURL("**/projects/*")
    const importedId = new URL(page.url()).pathname.split("/").at(-1) ?? ""
    assert.notEqual(importedId, firstId)
    await waitForPlacements(page, importedId, 8)
  } finally {
    await context.close()
  }
})
