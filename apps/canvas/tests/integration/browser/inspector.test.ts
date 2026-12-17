import assert from "node:assert/strict"
import type { BrowserContext, Locator, Page } from "playwright"
import { test, type OpenContext } from "./context.ts"

import type { Asset, Memo, MemoUpdate, Placement, Project } from "@/entities/project"

import { prepareEditorScene } from "./editor-scene.ts"

const origin = "http://127.0.0.1:5173"

type Color = readonly [number, number, number]
type Image = { name: string; color: Color }
type Bounds = { left: number; right: number; top: number; bottom: number; firstX: number; firstY: number }

async function openEditor(openContext: OpenContext, viewport: { width: number; height: number }, hasTouch = false) {

  const context = await openContext({ viewport, hasTouch, deviceScaleFactor: 1 })

  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
  await page.waitForURL("**/projects/*")
  return { context, page }
}

async function imageFiles(page: Page, images: readonly Image[], size = { width: 120, height: 90 }) {
  const encoded = await page.evaluate(({ items, size }) => items.map(({ name, color }) => {
    const canvas = document.createElement("canvas")
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    context.fillStyle = `rgb(${color.join(", ")})`
    context.fillRect(0, 0, canvas.width, canvas.height)
    return { name, data: canvas.toDataURL("image/png").split(",")[1] }
  }), { items: images, size })
  return encoded.map(({ name, data }) => ({
    name,
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  }))
}

async function upload(page: Page, images: readonly Image[], size?: { width: number; height: number }) {
  const files = await imageFiles(page, images, size)
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "이미지 추가", exact: true }).click()
  await (await chooser).setFiles(files)
}

async function imageBounds(page: Page, color: Color, minLeft?: number, tolerance = 0): Promise<Bounds> {
  await prepareEditorScene(page)
  const result = await page.waitForFunction(({ target, minLeft, tolerance }) => {
    const scene = window.readEditorScene?.()
    if (!scene) return false
    const { context, reference } = scene
    const { width, height } = reference
    const { data } = context.getImageData(0, 0, width, height)
    let left = width
    let right = -1
    let top = height
    let bottom = -1
    let firstX = -1
    let firstY = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4
        if (Math.abs(data[index] - target[0]) > tolerance ||
          Math.abs(data[index + 1] - target[1]) > tolerance ||
          Math.abs(data[index + 2] - target[2]) > tolerance) continue
        if (firstX < 0) {
          firstX = x
          firstY = y
        }
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    if (right < left || bottom < top) return false
    const rect = reference.getBoundingClientRect()
    if (minLeft !== undefined && left + rect.left <= minLeft) return false
    return {
      left: left + rect.left,
      right: right + rect.left,
      top: top + rect.top,
      bottom: bottom + rect.top,
      firstX: firstX + rect.left,
      firstY: firstY + rect.top,
    }
  }, { target: color, minLeft, tolerance })
  return result.jsonValue() as Promise<Bounds>
}

async function fitImage(page: Page, color: Color, tolerance = 0) {
  await imageBounds(page, color, undefined, tolerance)
  await page.getByRole("button", { name: "전체 보기", exact: true }).click()
  await paintedFrame(page)
  return imageBounds(page, color, undefined, tolerance)
}

async function paintedFrame(page: Page) {
  await page.evaluate(() =>
    new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
}

function inspectorPanel(page: Page, mobile: boolean) {
  return page.getByRole(mobile ? "dialog" : "complementary", { name: "이미지 속성", exact: true })
}

async function thumbnailColor(page: Page): Promise<number[]> {
  return page.getByRole("complementary", { name: "이미지 속성" })
    .getByRole("img", { name: "선택한 이미지", exact: true })
    .evaluate(async (image) => {
      if (!(image instanceof HTMLImageElement)) throw new Error("Thumbnail is unavailable")
      await image.decode()
      const canvas = document.createElement("canvas")
      canvas.width = 1
      canvas.height = 1
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Canvas 2D is unavailable")
      context.drawImage(image, 0, 0, 1, 1)
      return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3))
    })
}

async function waitForThumbnail(page: Page, color: Color) {
  await page.waitForFunction(async (target) => {
    const image = document.querySelector('aside[aria-label="이미지 속성"] img[alt="선택한 이미지"]')
    if (!(image instanceof HTMLImageElement) || !image.complete) return false
    try {
      await image.decode()
    } catch {
      return false
    }
    const canvas = document.createElement("canvas")
    canvas.width = 1
    canvas.height = 1
    const context = canvas.getContext("2d")
    if (!context) return false
    context.drawImage(image, 0, 0, 1, 1)
    const pixel = context.getImageData(0, 0, 1, 1).data
    return pixel[0] === target[0] && pixel[1] === target[1] && pixel[2] === target[2]
  }, color)
}

function center(bounds: Bounds) {
  return { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 }
}

async function panWithTouch(
  context: BrowserContext,
  page: Page,
  x: number,
  y: number,
  delta = { x: 48, y: 0 },
  steps = 2,
  beforeRelease?: () => Promise<void>,
) {
  const session = await context.newCDPSession(page)
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
    for (let step = 1; step <= steps; step++) {
      const fraction = step / steps
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x: x + delta.x * fraction, y: y + delta.y * fraction }],
      })
      if (steps > 2) await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
    }
    try {
      await beforeRelease?.()
    } finally {
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    }
  } finally {
    await session.detach()
  }
}

async function stableTouchPoint(target: Locator) {
  const page = target.page()
  const control = await target.elementHandle()
  const exposedCenter = (element: Element) => {
    const bounds = element.getBoundingClientRect()
    const x = bounds.x + bounds.width / 2
    const y = bounds.y + bounds.height / 2
    const hit = document.elementFromPoint(x, y)
    return hit && element.contains(hit) && { x, y }
  }
  await page.waitForFunction(exposedCenter, control)
  await control.waitForElementState("stable")
  const point = await page.waitForFunction(exposedCenter, control)
  const hit = await point.jsonValue()
  assert.ok(hit)
  return hit
}

async function expandInspectorFrom(target: Locator, panel: Locator) {
  const page = target.page()
  const heading = panel.getByRole("heading", { level: 2 }).first()
  const before = await stableTouchPoint(heading)
  const { x, y } = await stableTouchPoint(target)
  await panWithTouch(page.context(), page, x, y, { x: 0, y: -y * 0.9 }, 12)
  const title = await heading.elementHandle()
  await page.waitForFunction(({ element, initialY }) => {
    const { top, height } = element.getBoundingClientRect()
    return top + height / 2 < initialY - height
  }, { element: title, initialY: before.y })
  await title.waitForElementState("stable")
}

async function waitForMemoSave(page: Page) {
  await page.waitForFunction(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const count = await new Promise<number>((resolve, reject) => {
        const request = database.transaction("memoUpdates").objectStore("memoUpdates").count()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      return count > 0
    } finally {
      database.close()
    }
  })
}

async function openMemo(tab: Page, color: Color) {
  const bounds = await fitImage(tab, color)
  await tab.mouse.dblclick(center(bounds).x, bounds.bottom + 24)
  const memo = tab.getByRole("textbox", { name: "메모", exact: true })
  await memo.waitFor()
  return memo
}

async function waitForBody(tab: Page, body: string) {
  await tab.waitForFunction((value) => (
    document.querySelector<HTMLTextAreaElement>('textarea[aria-label="메모"]')?.value === value
  ), body)
}

type ProjectNotice = { projectId: string; revision: number }

async function relayNotices(tab: Page, notices: readonly ProjectNotice[]) {
  await tab.evaluate(async (messages) => {
    const sender = new BroadcastChannel("canvas:projects")
    const observer = new BroadcastChannel(sender.name)
    try {
      await new Promise<void>((resolve) => {
        let received = 0
        observer.onmessage = () => {
          received += 1
          if (received === messages.length) resolve()
        }
        for (const notice of messages) sender.postMessage(notice)
      })
    } finally {
      observer.close()
      sender.close()
    }
  }, notices)
}

for (const layout of [
  { name: "데스크톱", viewport: { width: 1200, height: 760 }, hasTouch: false, textSize: "100%" },
  { name: "모바일", viewport: { width: 390, height: 844 }, hasTouch: true, textSize: "100%" },
  { name: "글자를 두 배로 키운 짧은 모바일 화면", viewport: { width: 320, height: 300 }, hasTouch: true, textSize: "200%" },
  { name: "글자를 두 배로 키운 높이 240px 모바일 화면", viewport: { width: 320, height: 240 }, hasTouch: true, textSize: "200%" },
]) {
  test(`${layout.name}에서 빈 캔버스의 이미지 추가로 첫 사진을 열면 내보내기가 활성화된다`, async ({ openContext }) => {
    const { page } = await openEditor(openContext, layout.viewport, layout.hasTouch)
    await page.evaluate((size) => { document.documentElement.style.fontSize = size }, layout.textSize)
    const canvas = page.getByRole("region", { name: "캔버스", exact: true })
    const empty = canvas.getByText("캔버스에 이미지가 없습니다.", { exact: true })
    const add = canvas.getByRole("button", { name: "캔버스에 이미지 추가", exact: true })
    const toolbarAdd = page.getByRole("button", { name: "이미지 추가", exact: true })
    const exportImage = page.getByRole("button", { name: "이미지 내보내기", exact: true })
    await empty.waitFor()
    await toolbarAdd.waitFor()
    assert.equal(await exportImage.isDisabled(), true)
    const [addBox, toolbarBox, fileBox] = await Promise.all([
      add.boundingBox(), toolbarAdd.boundingBox(), exportImage.boundingBox(),
    ])
    assert.ok(addBox && toolbarBox && fileBox)
    assert.ok(fileBox.y + fileBox.height <= addBox.y)
    assert.ok(addBox.y + addBox.height <= toolbarBox.y)

    const activate = () => layout.hasTouch ? add.tap() : add.press("Enter")
    const [cancelled] = await Promise.all([page.waitForEvent("filechooser"), activate()])
    await cancelled.setFiles([])
    assert.equal(await empty.isVisible(), true)
    assert.equal(await exportImage.isDisabled(), true)

    const color: Color = [145, 65, 185]
    const files = await imageFiles(page, [{ name: "first-photo.png", color }])
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), activate()])
    await chooser.setFiles(files)
    await imageBounds(page, color)
    await empty.waitFor({ state: "hidden" })
    await add.waitFor({ state: "hidden" })
    assert.equal(await toolbarAdd.isVisible(), true)
    assert.equal(await exportImage.isEnabled(), true)
    if (layout.hasTouch) await exportImage.tap()
    else await exportImage.click()
    await page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
      .getByRole("img", { name: "내보내기 미리보기", exact: true }).waitFor()
  })
}

test("데스크톱에서 이미지 선택으로 속성을 열고 닫으면 진입 버튼에 초점을 돌린다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "portrait.png", color }])
  const bounds = await fitImage(page, color)
  const panel = page.getByRole("complementary", { name: "이미지 속성" })
  if (await panel.isVisible()) await panel.getByRole("button", { name: "이미지 속성 닫기" }).click()

  await page.mouse.click(bounds.left - 16, (bounds.top + bounds.bottom) / 2)
  assert.equal(await panel.isVisible(), false)
  const workSurface = page.getByRole("region", { name: "캔버스", exact: true })
  const beforeOpen = await workSurface.boundingBox()
  assert.ok(beforeOpen)

  await page.mouse.click(center(bounds).x, center(bounds).y)
  await panel.waitFor({ state: "visible" })
  assert.deepEqual(await workSurface.boundingBox(), beforeOpen)
  assert.equal(await panel.getByText("portrait.png", { exact: true }).count(), 1)
  assert.equal(await panel.getByRole("button", { name: "이름 수정", exact: true }).count(), 0)
  assert.deepEqual(await thumbnailColor(page), color)
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const startingWidth = Number(await width.inputValue())
  const rightHandle = workSurface.getByRole("button", { name: "이미지 오른쪽 조절점", exact: true })
  await rightHandle.focus()
  await rightHandle.press("ArrowDown")
  assert.equal(Number(await width.inputValue()), startingWidth)
  await rightHandle.press("ArrowRight")
  await panel.getByText(new RegExp(`^현재 ${startingWidth + 1} × `)).waitFor()
  await panel.getByRole("button", { name: "이미지 속성 닫기", exact: true }).click()
  await panel.waitFor({ state: "hidden" })
  const trigger = page.getByRole("button", { name: "이미지 속성", exact: true })
  assert.equal(await trigger.evaluate((element) => document.activeElement === element), true)

  await page.setViewportSize({ width: 1000, height: 900 })
  const more = page.getByRole("button", { name: "캔버스 도구 더보기", exact: true })
  const tools = page.getByRole("dialog", { name: "캔버스 도구", exact: true })
  await more.click()
  const hand = tools.getByRole("radio", { name: "화면 이동", exact: true })
  await hand.click()
  await tools.waitFor({ state: "hidden" })
  await more.press("Enter")
  assert.equal(await tools.getByRole("radio", { name: "화면 이동", exact: true, checked: true }).isVisible(), true)
  await tools.getByRole("button", { name: "이미지 속성", exact: true }).click()
  await tools.waitFor({ state: "hidden" })
  await panel.getByRole("button", { name: "이미지 속성 닫기", exact: true }).click()
  assert.equal(await more.evaluate((element) => document.activeElement === element), true)
})

async function openSizePanel(page: Page, mobile = false) {
  const color: Color = [23, 129, 160]
  await upload(page, [{ name: "square.png", color }], { width: 500, height: 500 })
  const point = center(await fitImage(page, color))
  if (mobile) await page.touchscreen.tap(point.x, point.y)
  else await page.mouse.click(point.x, point.y)
  const panel = inspectorPanel(page, mobile)
  if (!await panel.isVisible()) await page.getByRole("button", { name: "이미지 속성", exact: true }).click()
  return panel
}

async function expectPlacementSize(panel: Locator, width: number, height: number) {
  const summary = `현재 ${width.toLocaleString("ko-KR")} × ${height.toLocaleString("ko-KR")} px`
  await panel.getByText(summary, { exact: true }).waitFor()
  assert.equal(Number(await panel.getByRole("spinbutton", { name: "이미지 너비 (px)" }).inputValue()), width)
  assert.equal(Number(await panel.getByRole("spinbutton", { name: "이미지 높이 (px)" }).inputValue()), height)
  const slider = panel.getByRole("slider", { name: "배치 비율" })
  assert.equal(Number(await slider.inputValue()), Number((width / 500 * 100).toFixed(2)))
}

test("모바일에서 배치 비율을 끄는 동안 입력란과 현재 치수가 함께 바뀐다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const panel = await openSizePanel(page, true)
  const slider = panel.getByRole("slider", { name: "배치 비율" })
  const track = panel.getByRole("group", { name: "배치 비율", exact: true }).locator(".percent-track")
  const { y } = await stableTouchPoint(track)
  const bounds = await track.boundingBox()
  assert.ok(bounds)
  const touch = await context.newCDPSession(page)
  try {
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart",
      touchPoints: [{ x: bounds.x + bounds.width * 0.4, y }] })
    let width = 500
    for (const position of [0.6, 0.25]) {
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove",
        touchPoints: [{ x: bounds.x + bounds.width * position, y }] })
      await paintedFrame(page)
      const next = Number((Number(await slider.inputValue()) * 5).toFixed(2))
      assert.notEqual(next, width)
      await expectPlacementSize(panel, next, next)
      width = next
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await expectPlacementSize(panel, width, width)
  } finally {
    await touch.detach()
  }
})

test("치수 입력을 확정하면 배치 비율과 다른 치수가 편집 모드에 맞춰 바뀐다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const panel = await openSizePanel(page)
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)" })
  const height = panel.getByRole("spinbutton", { name: "이미지 높이 (px)" })
  await width.fill("562.95")
  await width.press("Enter")
  await expectPlacementSize(panel, 562.95, 562.95)
  await height.fill("450")
  await height.press("Tab")
  await expectPlacementSize(panel, 450, 450)

  await panel.getByRole("radio", { name: "비율 유지하지 않음", exact: true }).press("Space")
  await height.fill("700")
  await height.press("Enter")
  await expectPlacementSize(panel, 450, 700)
})

test("저장이 지연되는 동안 배치 비율을 변경했다가 되돌려도 마지막 치수를 저장한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const panel = await openSizePanel(page)
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)" })
  const projectId = new URL(page.url()).pathname.split("/").at(-1)
  assert.ok(projectId)
  const gate = await page.evaluateHandle(async (id) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const readProject = (store: IDBObjectStore) => new Promise<Project>((resolve, reject) => {
      const request: IDBRequest<Project> = store.get(id)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const transaction = database.transaction("projects", "readwrite")
    const store = transaction.objectStore("projects")
    let locked = true
    const revision = await new Promise<number>((resolve, reject) => {
      const request: IDBRequest<Project> = store.get(id)
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        function keepOpen() {
          if (locked) store.count().onsuccess = keepOpen
        }
        keepOpen()
        resolve(request.result.revision)
      }
    })
    return {
      release: () => { locked = false },
      revision,
      saved: () => readProject(database.transaction("projects").objectStore("projects")),
      close: () => database.close(),
    }
  }, projectId)

  try {
    const slider = panel.getByRole("slider", { name: "배치 비율" })
    await slider.press("PageUp")
    const next = Number((Number(await slider.inputValue()) * 5).toFixed(2))
    assert.notEqual(next, 500)
    await expectPlacementSize(panel, next, next)
    await width.fill("500")
    await width.press("Enter")
    await expectPlacementSize(panel, 500, 500)
    await gate.evaluate((storage) => storage.release())
    const saved = await gate.evaluate(async (storage) => ({
      updates: (await storage.saved()).revision - storage.revision,
    }))
    assert.equal(saved.updates, 2)
    await expectPlacementSize(panel, 500, 500)
  } finally {
    await gate.evaluate((storage) => {
      storage.release()
      storage.close()
    })
    await gate.dispose()
  }
  await page.reload()
  const point = center(await fitImage(page, [23, 129, 160]))
  await page.mouse.click(point.x, point.y)
  if (!await panel.isVisible()) await page.getByRole("button", { name: "이미지 속성", exact: true }).click()
  await expectPlacementSize(panel, 500, 500)
})

test("데스크톱에서 메모를 더블클릭하면 캔버스에서 편집하고 다시 열어 저장값을 읽는다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [30, 150, 75]
  await upload(page, [{ name: "memo.png", color }])
  let bounds = await fitImage(page, color)
  const panel = page.getByRole("complementary", { name: "이미지 속성" })
  await page.mouse.dblclick(center(bounds).x, center(bounds).y)
  await panel.waitFor({ state: "visible" })

  await paintedFrame(page)
  bounds = await imageBounds(page, color)
  await page.mouse.dblclick(center(bounds).x, bounds.bottom + 24)
  const memo = page.getByRole("textbox", { name: "메모", exact: true })
  await memo.waitFor({ state: "visible" })
  assert.equal(await memo.evaluate((element) => document.activeElement === element), true)
  assert.equal(await panel.isVisible(), true)
  await memo.fill("그림의 자세를 참고")
  await memo.press("Escape")
  await memo.waitFor({ state: "hidden" })
  assert.equal(await panel.isVisible(), true)
  const canvasArea = page.getByLabel("캔버스 작업 영역", { exact: true })
  assert.equal(await canvasArea.evaluate((element) => document.activeElement === element), true)
  await waitForMemoSave(page)

  await page.reload()
  bounds = await fitImage(page, color)
  await page.mouse.dblclick(center(bounds).x, bounds.bottom + 24)
  await memo.waitFor({ state: "visible" })
  assert.equal(await memo.inputValue(), "그림의 자세를 참고")
})

test("SVG 메모가 단어 사이에서 줄을 바꾸고 편집기에서 보이는 세 번째 줄까지 담는다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [30, 150, 75]
  await upload(page, [{ name: "memo.png", color }])
  const bounds = await fitImage(page, color)
  await page.mouse.dblclick(center(bounds).x, bounds.bottom + 24)
  const memo = page.getByRole("textbox", { name: "메모", exact: true })
  const words = ["LABEL", "REPORT", "THIRD"]
  const body = `${words[0]} ${words[1]}\n${words[2]}`
  await memo.fill(body)
  const editorLineHeight = await memo.evaluate((field) => parseFloat(getComputedStyle(field).lineHeight))

  const trigger = page.getByRole("button", { name: "이미지 내보내기", exact: true })
  await trigger.click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await panel.getByText("SVG", { exact: true }).click()
  const ready = page.waitForEvent("download")
  await panel.getByRole("button", { name: "이미지 저장", exact: true }).click()
  const download = await ready
  const chunks = []
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
  const lines = await page.evaluate((source) => {
    const svg = new DOMParser().parseFromString(source, "image/svg+xml")
    return Array.from(svg.querySelectorAll("text"), (line) => ({ text: line.textContent, y: Number(line.getAttribute("y")) }))
  }, Buffer.concat(chunks).toString())
  assert.deepEqual(lines.map(({ text }) => text), words)
  assert.deepEqual(lines.slice(1).map(({ y }, index) => y - lines[index].y), [editorLineHeight, editorLineHeight])
  const warning = panel.getByRole("alert").filter({ hasText: "일부 잘립니다" })
  assert.equal(await warning.count(), 0)

  await panel.getByRole("button", { name: "이미지 내보내기 닫기", exact: true }).click()
  await panel.waitFor({ state: "hidden" })
  await memo.fill(`${body}\nFOURTH`)
  await trigger.click()
  await panel.getByText("SVG", { exact: true }).click()
  await warning.waitFor()
})

test("두 탭에서 반복된 메모 글자의 서로 다른 위치를 지우면 두 삭제가 모두 저장된다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [30, 150, 75]
  await upload(page, [{ name: "memo.png", color }])

  const first = await openMemo(page, color)
  const repeated = "가가가가"
  await first.fill(repeated)
  await waitForMemoSave(page)

  const other = await context.newPage()
  other.setDefaultTimeout(5000)
  await other.goto(page.url())
  const second = await openMemo(other, color)
  await waitForBody(other, repeated)

  await Promise.all([
    first.evaluate((memo: HTMLTextAreaElement) => memo.setSelectionRange(0, 0)),
    second.evaluate((memo: HTMLTextAreaElement) => memo.setSelectionRange(memo.value.length - 1, memo.value.length)),
  ])
  await Promise.all([first.press("Delete"), second.press("Backspace")])

  const expected = repeated.slice(1, -1)
  await Promise.all([waitForBody(page, expected), waitForBody(other, expected)])
  await other.reload()
  await openMemo(other, color)
  await waitForBody(other, expected)
})

test("늦거나 중복된 알림을 받아도 최신 메모를 유지하고 놓친 편집과 저장 대기 중인 입력을 합친다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [30, 150, 75]
  await upload(page, [{ name: "memo.png", color }])
  const first = await openMemo(page, color)
  const initial = "참고 이미지"
  await first.fill(initial)
  await waitForMemoSave(page)

  const other = await context.newPage()
  other.setDefaultTimeout(5000)
  await other.goto(page.url())
  const second = await openMemo(other, color)
  await waitForBody(other, initial)

  const heldNotices = await page.evaluateHandle(() => {
    const notices: ProjectNotice[] = []
    const postMessage = BroadcastChannel.prototype.postMessage
    BroadcastChannel.prototype.postMessage = function (notice: ProjectNotice) {
      if (this.name === "canvas:projects") notices.push(notice)
      else postMessage.call(this, notice)
    }
    return notices
  })

  async function waitForNotice(index: number) {
    const notice = await page.waitForFunction(({ notices, index }) => notices[index], { notices: heldNotices, index })
    return notice.jsonValue()
  }

  await first.fill(`${initial} 설명`)
  const earlier = await waitForNotice(0)
  const latestBody = `${initial} 설명과 색상`
  await first.fill(latestBody)
  const latest = await waitForNotice(1)
  assert.ok(latest.revision > earlier.revision)
  assert.equal(await second.inputValue(), initial)
  await relayNotices(other, [latest])
  await waitForBody(other, latestBody)
  await relayNotices(other, [latest, earlier, latest])
  await paintedFrame(other)
  assert.equal(await second.inputValue(), latestBody)

  await other.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction = function (stores, mode, options) {
      const result = transaction.call(this, stores, mode, options)
      const names = typeof stores === "string" ? [stores] : Array.from(stores)
      if (mode === "readwrite" && names.includes("memoUpdates")) {
        IDBDatabase.prototype.transaction = transaction
        queueMicrotask(() => result.abort())
      }
      return result
    }
  })
  const prefix = "내 수정 "
  await second.evaluate((memo: HTMLTextAreaElement) => memo.setSelectionRange(0, 0))
  await other.keyboard.insertText(prefix)
  const retry = other.getByRole("button", { name: "메모 저장 다시 시도", exact: true })
  await retry.waitFor()

  const suffix = " 및 구도"
  await first.evaluate((memo: HTMLTextAreaElement) => memo.setSelectionRange(memo.value.length, memo.value.length))
  await page.keyboard.insertText(suffix)
  await waitForNotice(2)
  assert.equal(await second.inputValue(), prefix + latestBody)
  await other.evaluate(() => {
    if (document.visibilityState !== "visible") throw new Error("Expected a visible page")
    document.dispatchEvent(new Event("visibilitychange"))
  })
  const merged = prefix + latestBody + suffix
  await waitForBody(other, merged)
  assert.equal(await second.evaluate((element) => element === document.activeElement), true)
  await retry.click()
  await waitForBody(page, merged)
  await other.reload()
  await openMemo(other, color)
  await waitForBody(other, merged)
})

test("같은 이름의 이미지를 바꾸면 썸네일 한 세트만 갱신하고 스크롤을 유지한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1024, height: 480 })
  const red: Color = [220, 30, 40]
  const blue: Color = [35, 70, 220]
  await upload(page, [
    { name: "same.png", color: red },
    { name: "same.png", color: blue },
  ])
  await fitImage(page, blue)
  const blueBounds = await imageBounds(page, blue)
  const panel = page.getByRole("complementary", { name: "이미지 속성" })
  await page.mouse.dblclick(center(blueBounds).x, center(blueBounds).y)
  await panel.waitFor({ state: "visible" })
  await waitForThumbnail(page, blue)
  assert.deepEqual(await thumbnailColor(page), blue)
  assert.equal(await panel.getByRole("img", { name: "선택한 이미지", exact: true }).count(), 1)
  assert.equal(await panel.getByText("same.png", { exact: true }).count(), 1)

  await panel.getByRole("img", { name: "선택한 이미지", exact: true }).evaluate((element) => {
    if (!(element instanceof HTMLImageElement)) throw new Error("Thumbnail is unavailable")
    element.src = "data:image/png;base64,AA=="
  })
  await panel.getByRole("img", { name: "미리보기를 불러오지 못했습니다.", exact: true }).waitFor()
  assert.ok(await panel.getByText("same.png", { exact: true }).isVisible())

  const redBounds = await imageBounds(page, red)
  const settings = panel.getByRole("region", { name: "이미지 속성 설정" })
  const scrollBefore = await settings.evaluate((element) => {
    element.scrollTop = 80
    return { page: window.scrollY, panel: element.scrollTop }
  })
  assert.ok(scrollBefore.panel > 0)
  await page.mouse.click(redBounds.firstX + 5, redBounds.firstY + 5)
  await waitForThumbnail(page, red)
  assert.deepEqual(await thumbnailColor(page), red)
  assert.equal(await panel.getByRole("img", { name: "선택한 이미지", exact: true }).count(), 1)
  assert.equal(await panel.getByText("same.png", { exact: true }).count(), 1)
  assert.deepEqual(await settings.evaluate((element) => ({ page: window.scrollY, panel: element.scrollTop })), scrollBefore)
})

for (const { viewport, size, touch } of [
  { viewport: { width: 1440, height: 900 }, size: { width: 1040, height: 500 }, touch: false },
]) {
  test(`${viewport.width}px에서 전체 보기를 누르면 열린 속성 패널이 이미지와 메모를 가리지 않는다`, async ({ openContext }) => {
    const { page } = await openEditor(openContext, viewport, touch)
    const color: Color = [220, 30, 40]
    await upload(page, [{ name: "fit.png", color }], size)
    const initial = await fitImage(page, color)

    if (touch) await page.getByRole("button", { name: "이미지 속성", exact: true }).tap()
    else await page.mouse.dblclick(center(initial).x, center(initial).y)
    const panel = page.getByRole("complementary", { name: "이미지 속성", exact: true })
    await panel.waitFor()
    assert.deepEqual(await imageBounds(page, color), initial)

    await fitImage(page, color)
    const content = await page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas").first().evaluate((node) => {
      if (!(node instanceof HTMLCanvasElement)) throw new Error("Canvas is unavailable")
      const context = node.getContext("2d")
      if (!context) throw new Error("Canvas 2D is unavailable")
      const { width, height } = node
      const { data } = context.getImageData(0, 0, width, height)
      const canvas = node.getBoundingClientRect()
      const bounds = { left: width, top: height, right: 0, bottom: 0 }
      for (let index = 3; index < data.length; index += 4) {
        if (data[index] === 0) continue
        const pixel = (index - 3) / 4
        const x = pixel % width
        const y = Math.floor(pixel / width)
        bounds.left = Math.min(bounds.left, x)
        bounds.top = Math.min(bounds.top, y)
        bounds.right = Math.max(bounds.right, x + 1)
        bounds.bottom = Math.max(bounds.bottom, y + 1)
      }
      return {
        left: canvas.left + bounds.left, top: canvas.top + bounds.top,
        right: canvas.left + bounds.right, bottom: canvas.top + bounds.bottom,
      }
    })
    const position = await panel.boundingBox()
    assert.ok(position)
    assert.ok(content.right > content.left && content.bottom > content.top)
    assert.ok(content.right <= position.x || content.bottom <= position.y ||
      content.left >= position.x + position.width || content.top >= position.y + position.height,
    `그려진 작업 범위 ${JSON.stringify(content)}가 속성 패널 ${JSON.stringify(position)}에 겹쳤다`)
  })
}

async function tapSelectedMemo(page: Page) {
  const target = await page.getByRole("button", { name: "메모 편집", exact: true }).boundingBox()
  assert.ok(target)
  const x = target.x + target.width / 2
  const y = target.y + target.height / 2
  await page.touchscreen.tap(x, y)
}

test("모바일 이미지 속성의 두 높이에서 상단 조작을 숨기고 닫으면 포커스와 ZIP 저장을 복원한다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "mobile.png", color }])
  const bounds = await fitImage(page, color)
  await page.touchscreen.tap(center(bounds).x, center(bounds).y)
  await page.getByLabel("화면 이동", { exact: true }).click()

  const trigger = page.getByRole("button", { name: "이미지 속성", exact: true })
  const files = page.getByRole("button", { name: "파일 메뉴", exact: true })
  const headerControls = [
    page.getByRole("link", { name: "프로젝트 목록", exact: true }),
    page.getByRole("heading", { level: 1 }),
    page.getByRole("button", { name: "프로젝트 제목 수정", exact: true }),
    page.getByRole("button", { name: "이미지 내보내기", exact: true }),
    files,
  ]
  const headerElements = await Promise.all(headerControls.map((control) => control.elementHandle()))
  const visibleHeader = () => page.evaluate((elements) => elements.map((element) =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true })), headerElements)
  const fit = page.getByRole("button", { name: "전체 보기", exact: true })
  const stage = page.getByRole("region", { name: "캔버스", exact: true })
  const filesPoint = await stableTouchPoint(files)
  const stageBox = await stage.boundingBox()
  assert.ok(stageBox)

  assert.deepEqual(await visibleHeader(), headerControls.map(() => true))
  await trigger.tap()
  const panel = inspectorPanel(page, true)
  const close = panel.getByRole("button", { name: "이미지 속성 닫기", exact: true })
  const heading = panel.getByRole("heading", { name: "mobile.png", exact: true })
  const focus = page.locator(":focus")
  await close.and(focus).waitFor({ timeout: 2000 })
  const compactHeading = await stableTouchPoint(heading)
  assert.equal(await panel.getByRole("button", { name: /속성 시트 (전체 화면으로 펼치기|접기)/ }).count(), 0)
  const compactPanel = await panel.boundingBox()
  assert.ok(compactPanel && filesPoint.y < compactPanel.y)
  assert.deepEqual(await visibleHeader(), headerControls.map(() => false), "기본 높이에서 홈, 제목과 파일 조작을 숨긴다")
  await page.touchscreen.tap(filesPoint.x, filesPoint.y)
  await panel.waitFor({ state: "hidden" })
  assert.equal(await page.getByRole("menu").count(), 0)
  await trigger.and(focus).waitFor()
  for (const control of headerControls) await control.waitFor()
  assert.deepEqual(await visibleHeader(), headerControls.map(() => true))

  await trigger.tap()
  await close.and(focus).waitFor()

  const beforeBackgroundGestures = await stableTouchPoint(close)

  const canvasX = stageBox.x + 20
  const canvasY = (stageBox.y + compactHeading.y) / 2
  await panWithTouch(context, page, canvasX, canvasY)
  const session = await context.newCDPSession(page)
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [
      { id: 0, x: canvasX + 20, y: canvasY }, { id: 1, x: canvasX + 60, y: canvasY },
    ] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [
      { id: 0, x: canvasX, y: canvasY }, { id: 1, x: canvasX + 80, y: canvasY },
    ] })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  } finally {
    await session.detach()
  }
  await paintedFrame(page)
  assert.deepEqual(await imageBounds(page, color), bounds)
  assert.equal(await panel.isVisible(), true)

  const afterBackgroundGestures = await stableTouchPoint(close)
  assert.deepEqual(afterBackgroundGestures, beforeBackgroundGestures)

  await expandInspectorFrom(heading, panel)
  assert.deepEqual(await visibleHeader(), headerControls.map(() => false), "펼친 높이에서 홈, 제목과 파일 조작을 숨긴다")
  for (const key of ["Shift+Tab", "Tab", "Tab"]) {
    await page.keyboard.press(key)
    assert.equal(await panel.locator(":focus").count(), 1)
  }
  const closePoint = await stableTouchPoint(close)
  await page.touchscreen.tap(closePoint.x, closePoint.y)
  await panel.waitFor({ state: "hidden" })
  await trigger.and(focus).waitFor()
  assert.equal(await trigger.getAttribute("aria-expanded"), "false")
  assert.deepEqual(await imageBounds(page, color), bounds)
  for (const control of headerControls) await control.waitFor()
  assert.deepEqual(await visibleHeader(), headerControls.map(() => true))

  await trigger.tap()
  await expandInspectorFrom(heading, panel)
  const expandedHeading = await stableTouchPoint(heading)
  const bottom = await page.evaluate(() => innerHeight - 2)
  await panWithTouch(context, page, expandedHeading.x, expandedHeading.y, { x: 0, y: bottom - expandedHeading.y }, 12)
  await panel.waitFor({ state: "hidden" })
  await trigger.and(focus).waitFor()
  for (const control of headerControls) await control.waitFor()
  assert.deepEqual(await visibleHeader(), headerControls.map(() => true))
  assert.deepEqual(await imageBounds(page, color), bounds)

  await files.tap()
  const saveZip = page.getByRole("menuitem", { name: "편집용 ZIP 저장", exact: true })
  const [download] = await Promise.all([page.waitForEvent("download"), saveZip.tap()])
  assert.match(download.suggestedFilename(), /\.nwlee\.zip$/)
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
  assert.deepEqual([...Buffer.concat(chunks).subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04])

  for (let gesture = 0; gesture < 10; gesture++) await panWithTouch(context, page, canvasX, canvasY)
  await paintedFrame(page)
  const imageOutside = await page.evaluate((target) => {
    const scene = window.readEditorScene?.()
    if (!scene) throw new Error("Canvas is unavailable")
    const { data } = scene.context.getImageData(0, 0, scene.reference.width, scene.reference.height)
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] === target[0] && data[index + 1] === target[1] && data[index + 2] === target[2]) return false
    }
    return true
  }, color)
  assert.equal(imageOutside, true)
  await fit.tap()
  assert.deepEqual(await imageBounds(page, color), bounds)

  await page.getByLabel("선택", { exact: true }).click()
  await tapSelectedMemo(page)
  const memo = page.getByRole("textbox", { name: "메모", exact: true })
  await memo.waitFor({ state: "visible" })
  assert.equal(await memo.evaluate((element) => document.activeElement === element), true)
  await memo.fill("모바일 메모")
  await memo.press("Escape")
  await waitForMemoSave(page)
  await tapSelectedMemo(page)
  assert.equal(await memo.inputValue(), "모바일 메모")
})

for (const { input, outside } of [
  { input: "X 버튼", outside: false },
  { input: "시트 바깥", outside: true },
]) {
  test(`일반 모션에서 ${input}을 탭하면 이미지 속성과 오버레이가 첫 프레임에 사라진다`, async ({ openContext }) => {
    const { page } = await openEditor(openContext, { width: 390, height: 844 }, true)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const color: Color = [145, 65, 185]
    await upload(page, [{ name: "mobile.png", color }])
    const bounds = await fitImage(page, color)
    const image = center(bounds)
    await page.touchscreen.tap(image.x, image.y)

    const trigger = page.getByRole("button", { name: "이미지 속성", exact: true })
    const fit = page.getByRole("button", { name: "전체 보기", exact: true })
    const files = page.getByRole("button", { name: "파일 메뉴", exact: true })
    const filesPoint = await stableTouchPoint(files)
    const filesButton = await files.elementHandle()

    await trigger.tap()
    const panel = inspectorPanel(page, true)
    const close = panel.getByRole("button", { name: "이미지 속성 닫기", exact: true })
    const point = outside ? filesPoint : await stableTouchPoint(close)
    const sheet = await panel.elementHandle()
    await sheet.waitForElementState("stable")
    assert.equal(await fit.isVisible(), false)

    const observation = await page.evaluateHandle(({ sheet, files, point }) => {
      const blocker = document.elementFromPoint(point.x, point.y)
      if (!blocker || sheet.contains(blocker) || files.contains(blocker)) {
        throw new Error("파일 메뉴 위치를 오버레이가 가려야 한다")
      }
      const state: {
        firstFrame: { sheetRemoved: boolean; backdropRemoved: boolean; filesReachable: boolean } | null
      } = { firstFrame: null }
      window.addEventListener("click", () => requestAnimationFrame(() => {
        state.firstFrame = {
          sheetRemoved: !sheet.isConnected,
          backdropRemoved: !blocker.isConnected,
          filesReachable: files.contains(document.elementFromPoint(point.x, point.y)),
        }
      }), { capture: true, once: true })
      return state
    }, { sheet, files: filesButton, point: filesPoint })

    await page.touchscreen.tap(point.x, point.y)
    const firstFrame = await page.waitForFunction((state) => state.firstFrame, observation)
    assert.deepEqual(await firstFrame.jsonValue(), {
      sheetRemoved: true,
      backdropRemoved: true,
      filesReachable: true,
    })
    await firstFrame.dispose()
    await observation.dispose()

    await trigger.and(page.locator(":focus")).waitFor()
    await fit.waitFor()
    assert.equal(await page.getByRole("menu", { name: "파일 메뉴", exact: true }).count(), 0)
    assert.deepEqual(await imageBounds(page, color), bounds)
  })
}

test("모바일 이미지 속성의 파일명, 이미지 탭과 너비 입력란에서 위로 스와이프하면 설정이 더 표시된다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "mobile.png", color }])
  const point = center(await fitImage(page, color))
  await page.touchscreen.tap(point.x, point.y)
  const trigger = page.getByRole("button", { name: "이미지 속성", exact: true })
  const panel = inspectorPanel(page, true)
  const heading = panel.getByRole("heading", { name: "mobile.png", exact: true })
  const imageTab = panel.getByRole("tab", { name: "이미지", exact: true })
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const opacity = panel.getByLabel("불투명도 (%)", { exact: true })
  const close = panel.getByRole("button", { name: "이미지 속성 닫기", exact: true })

  for (const target of [heading, imageTab, width]) {
    await trigger.tap()
    await heading.waitFor({ timeout: 2000 })
    const originalWidth = await width.inputValue()
    const field = await width.boundingBox()
    assert.ok(field)
    await expandInspectorFrom(target, panel)
    await stableTouchPoint(opacity)
    assert.equal(await imageTab.getAttribute("aria-selected"), "true")
    assert.equal(await width.inputValue(), originalWidth)
    assert.equal((await width.boundingBox())?.height, field.height)
    assert.equal(await width.and(page.locator(":focus")).count(), 0)
    await close.tap()
    await panel.waitFor({ state: "hidden" })
    await trigger.and(page.locator(":focus")).waitFor()
  }
})

test("모바일 이미지 속성은 스와이프 도중 드러난 영역에 불투명도 입력란을 표시한다", async ({ openContext }) => {
  const viewport = { width: 390, height: 844 }
  const { context, page } = await openEditor(openContext, viewport, true)
  const panel = await openSizePanel(page, true)
  const heading = panel.getByRole("heading", { name: "square.png", exact: true })
  await stableTouchPoint(heading)

  const grip = panel.locator("..").locator(".mobile-sheet-grip")
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const opacity = panel.getByLabel("불투명도 (%)", { exact: true })
  const [initialGrip, initialWidth, initialOpacity] = await Promise.all([
    grip.boundingBox(), width.boundingBox(), opacity.boundingBox(),
  ])
  assert.ok(initialGrip && initialWidth && initialOpacity)

  const x = initialGrip.x + initialGrip.width / 2
  const y = initialGrip.y + initialGrip.height / 2
  const clippedHeight = initialOpacity.y + initialOpacity.height - viewport.height
  assert.ok(clippedHeight > 0 && clippedHeight < y)
  const travel = (clippedHeight + y) / 2

  await panWithTouch(context, page, x, y, { x: 0, y: -travel }, 12, async () => {
    await paintedFrame(page)
    const [currentGrip, currentWidth, currentOpacity] = await Promise.all([
      grip.boundingBox(), width.boundingBox(), opacity.boundingBox(),
    ])
    assert.ok(currentGrip && currentWidth && currentOpacity)
    assert.ok(currentGrip.y > 0 && currentGrip.y < initialGrip.y, "시트가 두 스냅 위치 사이에 있어야 한다")
    assert.equal(currentWidth.width, initialWidth.width)
    assert.equal(currentWidth.height, initialWidth.height)
    assert.ok(currentOpacity.y > currentGrip.y && currentOpacity.y + currentOpacity.height < viewport.height)

    const receivesTouch = await opacity.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      return element.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2))
    })
    assert.equal(receivesTouch, true, "드러난 불투명도 입력란이 터치 대상이어야 한다")
  })
})

test("모바일 이미지 속성을 펼치면 위로 배경이 드러나고 핸들을 탭해도 높이를 유지한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const panel = await openSizePanel(page, true)
  const heading = panel.getByRole("heading", { name: "square.png", exact: true })
  const grip = panel.locator("..").locator(".mobile-sheet-grip")
  const surface = grip.locator("..")
  await expandInspectorFrom(heading, panel)

  const expanded = await surface.boundingBox()
  const handle = await grip.boundingBox()
  assert.ok(expanded && handle)
  await page.touchscreen.tap(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await paintedFrame(page)
  await (await surface.elementHandle()).waitForElementState("stable")
  assert.deepEqual(await surface.boundingBox(), expanded)
  assert.ok(expanded.y > 0, "펼친 시트 위에 배경이 드러나야 한다")
})

async function sheetEdgePixels(page: Page, gripY: number) {
  const screenshot = await page.screenshot()
  return page.evaluate(async ({ imageData, gripY }) => {
    const image = document.createElement("img")
    image.src = `data:image/png;base64,${imageData}`
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Screenshot pixels are unavailable")
    context.drawImage(image, 0, 0)
    const pixel = (x: number, y: number) =>
      Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3))
    return [12, canvas.width - 12].map((x) => ({
      inside: pixel(x, Math.ceil(gripY + 32)),
      bottom: [2, 4, 6].map((inset) => pixel(x, canvas.height - inset)),
    }))
  }, { imageData: screenshot.toString("base64"), gripY })
}

for (const { direction, initialHeight, nextHeight, travel } of [
  { direction: "위", initialHeight: 764, nextHeight: 868, travel: -180 },
  { direction: "아래", initialHeight: 868, nextHeight: 764, travel: 180 },
]) {
  test(`모바일 속성 시트를 ${direction}로 드래그하는 동안 화면 높이가 바뀌어도 위치와 하단 표시를 유지한다`, async ({ openContext }) => {
    const width = 447
    const { context, page } = await openEditor(openContext, { width, height: initialHeight }, true)
    const panel = await openSizePanel(page, true)
    const heading = panel.getByRole("heading", { name: "square.png", exact: true })
    if (travel > 0) await expandInspectorFrom(heading, panel)
    const grip = panel.locator("..").locator(".mobile-sheet-grip")
    const surface = grip.locator("xpath=..")
    const start = await stableTouchPoint(heading)
    const session = await context.newCDPSession(page)
    try {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart", touchPoints: [{ x: start.x, y: start.y }],
      })
      for (let step = 1; step <= 12; step++) {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ x: start.x, y: start.y + travel * step / 12 }],
        })
        await paintedFrame(page)
      }
      const [beforeGrip, beforeHeading] = await Promise.all([grip.boundingBox(), heading.boundingBox()])
      assert.ok(beforeGrip && beforeHeading)
      assert.ok(beforeGrip.y > 0 && beforeGrip.y < initialHeight / 2)
      const beforePixels = await sheetEdgePixels(page, beforeGrip.y)
      for (const edge of beforePixels) {
        for (const pixel of edge.bottom) assert.deepEqual(pixel, edge.inside)
      }

      await page.setViewportSize({ width, height: nextHeight })
      await paintedFrame(page)
      const [afterGrip, afterHeading] = await Promise.all([grip.boundingBox(), heading.boundingBox()])
      assert.ok(afterGrip && afterHeading)
      const afterPixels = await sheetEdgePixels(page, afterGrip.y)
      for (const edge of afterPixels) {
        for (const pixel of edge.bottom) assert.deepEqual(pixel, edge.inside)
      }
      assert.deepEqual(afterPixels.map((edge) => edge.bottom), beforePixels.map((edge) => edge.bottom))
      assert.ok(Math.abs(afterGrip.y - beforeGrip.y) <= 3, JSON.stringify({ beforeGrip, afterGrip }))
      assert.ok(Math.abs(afterHeading.y - beforeHeading.y) <= 3,
        JSON.stringify({ beforeHeading, afterHeading }))
      assert.equal(await surface.evaluate((element, height) => {
        const point = document.elementFromPoint(innerWidth / 2, height - 2)
        return point !== null && element.contains(point)
      }, nextHeight), true, "화면 하단에 시트 표면이 표시되어야 한다")

      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x: start.x, y: start.y + travel + Math.sign(travel) * 24 }],
      })
      await paintedFrame(page)
      const continuedGrip = await grip.boundingBox()
      assert.ok(continuedGrip)
      assert.ok((continuedGrip.y - afterGrip.y) * Math.sign(travel) > 4,
        JSON.stringify({ afterGrip, continuedGrip }))
    } finally {
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
      await session.detach()
    }
  })
}

test("가로 모바일 화면에서 속성 시트는 오른쪽 너비와 입력 크기를 유지하며 펼쳐진다", async ({ openContext }) => {
  const viewport = { width: 844, height: 390 }
  const { page } = await openEditor(openContext, viewport, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "landscape.png", color }])
  const point = center(await fitImage(page, color))
  await page.touchscreen.tap(point.x, point.y)
  await page.getByRole("button", { name: "이미지 속성", exact: true }).tap()
  const panel = inspectorPanel(page, true)
  const heading = panel.getByRole("heading", { name: "landscape.png", exact: true })
  await stableTouchPoint(heading)
  const widthField = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const [compact, field] = await Promise.all([panel.boundingBox(), widthField.boundingBox()])
  assert.ok(compact && field)
  assert.ok(compact.width < viewport.width)
  assert.ok(Math.abs(compact.x + compact.width - viewport.width) < 1)

  await expandInspectorFrom(heading, panel)
  const [expanded, expandedField] = await Promise.all([panel.boundingBox(), widthField.boundingBox()])
  assert.ok(expanded && expandedField)
  assert.equal(expanded.x, compact.x)
  assert.equal(expanded.width, compact.width)
  assert.equal(expandedField.width, field.width)
  assert.equal(expandedField.height, field.height)
})

test("모바일에서 가장자리에 걸친 메모를 한 번 탭하면 화면 위치를 유지하고 입력을 저장한다", async ({ openContext }) => {
  const viewport = { width: 390, height: 844 }
  const { context, page } = await openEditor(openContext, viewport, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "memo.png", color }], { width: 204, height: 142 })
  const fitted = await fitImage(page, color)
  for (let swipe = 0; swipe < 3; swipe++) await panWithTouch(context, page, fitted.left / 4, center(fitted).y)
  await paintedFrame(page)
  const image = await imageBounds(page, color)
  const memoAction = page.getByRole("button", { name: "메모 편집", exact: true })
  const canvas = await page.getByRole("region", { name: "캔버스", exact: true }).boundingBox()
  const note = await memoAction.boundingBox()
  assert.ok(canvas && note)
  const canvasRight = canvas.x + canvas.width
  assert.ok((note.x < canvasRight) && (note.x + note.width > canvasRight))
  const clear = { x: (canvas.x + image.left) / 2, y: center(image).y }
  const target = { x: (note.x + canvasRight) / 2, y: note.y + note.height / 2 }
  await page.touchscreen.tap(clear.x, clear.y)
  await memoAction.waitFor({ state: "hidden" })

  const memo = page.getByRole("textbox", { name: "메모", exact: true })
  const focusedMemo = memo.and(page.locator(":focus"))
  const text = "한 번 탭해 저장한 메모"
  await page.touchscreen.tap(target.x, target.y)
  await focusedMemo.waitFor()
  await paintedFrame(page)
  const documentBounds = await page.evaluate(() => ({
    x: window.scrollX,
    y: window.scrollY,
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }))
  assert.deepEqual(documentBounds, { x: 0, y: 0, ...viewport })
  assert.deepEqual(await imageBounds(page, color), image)
  await memo.fill(text)
  await page.touchscreen.tap(clear.x, clear.y)
  await memo.waitFor({ state: "hidden" })
  await waitForMemoSave(page)

  await page.touchscreen.tap(target.x, target.y)
  await focusedMemo.waitFor()
  assert.equal(await memo.inputValue(), text)
})

test("모바일 키보드가 메모 커서를 가릴 때만 시점을 옮기고 닫으면 복귀한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "memo.png", color }])
  const before = await fitImage(page, color)
  await tapSelectedMemo(page)

  const memo = page.getByRole("textbox", { name: "메모", exact: true })
  const openBox = await memo.boundingBox()
  assert.ok(openBox)
  const lineHeight = await memo.evaluate((input) => Number.parseFloat(getComputedStyle(input).lineHeight))
  const visibleHeight = Math.ceil(openBox.y + (lineHeight * 1.25))
  assert.ok(visibleHeight < openBox.y + openBox.height)
  await page.evaluate((height) => {
    if (!window.visualViewport) throw new Error("Visual viewport is unavailable")
    Object.defineProperty(window.visualViewport, "height", { configurable: true, value: height })
    window.visualViewport.dispatchEvent(new Event("resize"))
  }, visibleHeight)

  await paintedFrame(page)
  assert.deepEqual(await memo.boundingBox(), openBox)
  assert.deepEqual(await imageBounds(page, color), before)

  const body = "첫 줄\n두 번째 줄\n세 번째 줄"
  await page.keyboard.insertText(body)
  await page.waitForFunction((start) => {
    const active = document.activeElement
    return active instanceof HTMLTextAreaElement && active.getBoundingClientRect().top < start
  }, openBox.y)
  const revealed = await memo.boundingBox()
  assert.ok(revealed)
  assert.deepEqual({ ...revealed, y: openBox.y }, openBox)
  const scrollTop = await memo.evaluate((input) => input.scrollTop)
  const lineCount = body.split("\n").length
  const caretBottom = revealed.y + (lineCount * lineHeight) - scrollTop
  assert.ok(Math.abs(caretBottom - visibleHeight) <= 2)
  await paintedFrame(page)
  const moved = await imageBounds(page, color)
  assert.equal(moved.left, before.left)
  assert.equal(moved.right, before.right)
  assert.ok(Math.abs((moved.top - before.top) - (revealed.y - openBox.y)) <= 1)
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("ArrowUp")
  assert.ok(await memo.evaluate((input) =>
    input instanceof HTMLTextAreaElement && input.selectionEnd <= input.value.indexOf("\n")))
  await paintedFrame(page)
  assert.deepEqual(await memo.boundingBox(), revealed)

  await page.evaluate(() => {
    if (!window.visualViewport) throw new Error("Visual viewport is unavailable")
    Reflect.deleteProperty(window.visualViewport, "height")
    window.visualViewport.dispatchEvent(new Event("resize"))
  })
  await paintedFrame(page)
  assert.deepEqual(await memo.boundingBox(), openBox)
  assert.deepEqual(await imageBounds(page, color), before)
  assert.equal(await memo.inputValue(), body)
  assert.equal(await memo.evaluate((input) => document.activeElement === input), true)
  assert.deepEqual(await page.evaluate(() => [scrollX, scrollY]), [0, 0])
})

async function setVisualViewportHeight(page: Page, height: number | null) {
  await page.evaluate((height) => {
    const viewport = window.visualViewport
    if (!viewport) throw new Error("Visual viewport is unavailable")
    if (height === null) Reflect.deleteProperty(viewport, "height")
    else Object.defineProperty(viewport, "height", { configurable: true, value: height })
    viewport.dispatchEvent(new Event("resize"))
  }, height)
  await paintedFrame(page)
}

async function expectFullyExposed(target: Locator) {
  await target.page().waitForFunction((element) => {
    const viewport = window.visualViewport
    if (!viewport) return false
    const { top, bottom, left, right } = element.getBoundingClientRect()
    if (top < viewport.offsetTop - 1 || bottom > viewport.offsetTop + viewport.height + 1) return false
    if (left < viewport.offsetLeft - 1 || right > viewport.offsetLeft + viewport.width + 1) return false
    const x = (left + right) / 2
    return [top + 2, bottom - 2].every((y) => {
      const hit = document.elementFromPoint(x, y)
      return hit && element.contains(hit)
    })
  }, await target.elementHandle())
}

test("모바일 이미지 속성에서 화면 키보드가 치수를 가리지 않고 이미지와 메모 편집값을 유지한다", async ({ openContext }) => {
  const viewport = { width: 390, height: 844 }
  const keyboardHeight = 312
  const { page } = await openEditor(openContext, viewport, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "mobile.png", color }])
  const point = center(await fitImage(page, color))
  await page.touchscreen.tap(point.x, point.y)
  const trigger = page.getByRole("button", { name: "이미지 속성", exact: true })
  await trigger.tap()
  const panel = inspectorPanel(page, true)
  const heading = panel.getByRole("heading", { name: "mobile.png", exact: true })
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const height = panel.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })
  const imageTab = panel.getByRole("tab", { name: "이미지", exact: true })
  const memoTab = panel.getByRole("tab", { name: "메모", exact: true })
  const focus = page.locator(":focus")
  await heading.waitFor({ timeout: 2000 })
  const originalPosition = await stableTouchPoint(heading)
  await panel.getByRole("radio", { name: "비율 유지하지 않음", exact: true }).press("Space")
  await width.tap()
  await width.and(focus).waitFor()
  assert.ok(Math.abs((await stableTouchPoint(heading)).y - originalPosition.y) < 1)
  const nextWidth = Number(await width.inputValue()) - 20
  await width.fill(String(nextWidth))
  const widthFrame = width.locator("..")
  assert.equal((await widthFrame.textContent())?.trim(), "px")
  const compact = await panel.boundingBox()
  assert.ok(compact)
  const originalScroll = await page.evaluate(() => [scrollX, scrollY])

  try {
    await setVisualViewportHeight(page, viewport.height - keyboardHeight)
    await expectFullyExposed(widthFrame)
    await width.and(focus).waitFor()
    assert.equal(await width.inputValue(), String(nextWidth))
    const occluded = await panel.boundingBox()
    assert.ok(occluded && Math.abs(occluded.y - compact.y) < 1)
    assert.deepEqual(await page.evaluate(() => [scrollX, scrollY]), originalScroll)

    await setVisualViewportHeight(page, null)
    await expectFullyExposed(widthFrame)
    await width.and(focus).waitFor()
    assert.equal(await width.inputValue(), String(nextWidth))
    const restoredHeading = await stableTouchPoint(heading)
    if (restoredHeading.y > originalPosition.y / 2) await expandInspectorFrom(heading, panel)

    await setVisualViewportHeight(page, viewport.height - keyboardHeight)
    await page.keyboard.press("Tab")
    await height.and(focus).waitFor()
    await expectFullyExposed(height.locator(".."))
    assert.equal(await width.inputValue(), String(nextWidth))
    const nextHeight = Number(await height.inputValue()) - 10
    await height.fill(String(nextHeight))
    await height.press("Enter")
    await panel.getByText(`현재 ${nextWidth} × ${nextHeight} px`, { exact: true }).waitFor()

    await memoTab.tap()
    assert.equal(await memoTab.getAttribute("aria-selected"), "true")
    const fontSize = panel.getByRole("textbox", { name: "글자 크기 (px)", exact: true })
    await fontSize.tap()
    await expectFullyExposed(fontSize)
    const nextFontSize = Number(await fontSize.inputValue()) + 1
    await fontSize.fill(String(nextFontSize))
    await fontSize.press("Enter")
    assert.equal(await fontSize.inputValue(), String(nextFontSize))
    await setVisualViewportHeight(page, null)
    assert.equal(await panel.isVisible(), true)
    assert.deepEqual(await page.evaluate(() => [scrollX, scrollY]), originalScroll)

    await panel.getByRole("button", { name: "이미지 속성 닫기", exact: true }).tap()
    await panel.waitFor({ state: "hidden" })
    await page.reload()
    const restored = center(await fitImage(page, color))
    await page.touchscreen.tap(restored.x, restored.y)
    await trigger.tap()
    const imageTabPoint = await stableTouchPoint(imageTab)
    await page.touchscreen.tap(imageTabPoint.x, imageTabPoint.y)
    assert.equal(await width.inputValue(), String(nextWidth))
    assert.equal(await height.inputValue(), String(nextHeight))
    await memoTab.tap()
    assert.equal(await fontSize.inputValue(), String(nextFontSize))
  } finally {
    await setVisualViewportHeight(page, null)
  }
})

test("높이가 짧은 모바일 이미지 속성에서 Tab으로 높이 입력에 도달해 편집한다", async ({ openContext }) => {
  const viewport = { width: 320, height: 280 }
  const { page } = await openEditor(openContext, viewport, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "mobile.png", color }])
  const point = center(await fitImage(page, color))
  await page.touchscreen.tap(point.x, point.y)
  await page.getByRole("button", { name: "이미지 속성", exact: true }).tap()

  const panel = inspectorPanel(page, true)
  const close = panel.getByRole("button", { name: "이미지 속성 닫기", exact: true })
  const height = panel.getByRole("spinbutton", { name: "이미지 높이 (px)" })
  await close.and(page.locator(":focus")).waitFor()
  for (let step = 0; step < 8 && !await height.and(page.locator(":focus")).isVisible(); step++) {
    await page.keyboard.press("Tab")
  }
  await height.and(page.locator(":focus")).waitFor()
  await expectFullyExposed(height.locator(".."))
  const [panelBox, closeBox, fieldBox] = await Promise.all([panel.boundingBox(), close.boundingBox(), height.boundingBox()])
  assert.ok(panelBox && closeBox && fieldBox)
  assert.ok(fieldBox.y >= closeBox.y + closeBox.height, "이미지 높이 입력란은 고정 제목보다 아래에 표시된다")
  assert.ok(fieldBox.y + fieldBox.height <= panelBox.y + panelBox.height, "이미지 높이 입력란 전체가 패널 안에 표시된다")
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight), 0)

  await height.tap()
  const next = Number(await height.inputValue()) - 10
  await height.fill(String(next))
  await height.press("Enter")
  await panel.getByText(new RegExp(`^현재 .+ × ${next} px$`)).waitFor()
  assert.equal(await close.isVisible(), true)
  await close.tap()
  await panel.waitFor({ state: "hidden" })
})

test("320px 모바일 화면에서 글자를 두 배로 키우고 높이를 줄여도 속성을 조작할 수 있다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 320, height: 600 }, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "canvas-reference.png", color }])
  const point = center(await fitImage(page, color))
  await page.touchscreen.tap(point.x, point.y)
  const trigger = page.getByRole("button", { name: "이미지 속성", exact: true })
  await trigger.tap()
  await page.addStyleTag({ content: "html { font-size: 200%; }" })

  const panel = inspectorPanel(page, true)
  await expandInspectorFrom(panel.getByRole("heading", { name: "canvas-reference.png", exact: true }), panel)
  await panel.getByRole("tab", { name: "메모", exact: true }).tap()
  const memoSettings = panel.getByRole("tabpanel", { name: /메모 설정/ })
  const directions = memoSettings.getByRole("radiogroup", { name: "부착 방향", exact: true })
  for (const name of ["위", "아래", "오른쪽", "왼쪽"]) {
    const direction = directions.getByRole("radio", { name, exact: true })
    const touchTarget = direction.locator("xpath=ancestor::label")
    await touchTarget.scrollIntoViewIfNeeded()
    const [target, settings] = await Promise.all([touchTarget.boundingBox(), memoSettings.boundingBox()])
    assert.ok(target && settings)
    assert.ok(target.x >= settings.x && target.x + target.width <= settings.x + settings.width)
    await touchTarget.tap()
    await direction.and(directions.getByRole("radio", { checked: true })).waitFor()
  }
  assert.equal(await memoSettings.evaluate((element) => element.scrollWidth - element.clientWidth), 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)

  await page.setViewportSize({ width: 320, height: 280 })
  await panel.getByRole("tab", { name: "이미지", exact: true }).tap()
  const height = panel.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })
  await height.scrollIntoViewIfNeeded()
  const [field, panelBox] = await Promise.all([height.boundingBox(), panel.boundingBox()])
  assert.ok(field && panelBox)
  const settings = await panel.getByRole("region", { name: "이미지 속성 설정" }).evaluate((body) => ({
    scrollTop: body.scrollTop, scrollHeight: body.scrollHeight, height: body.clientHeight,
    top: body.getBoundingClientRect().top, bottom: body.getBoundingClientRect().bottom,
  }))
  assert.ok(field.y + field.height <= panelBox.y + panelBox.height, JSON.stringify({ field, panelBox, settings }))
  await height.tap()
  const nextHeight = Number(await height.inputValue()) - 10
  await height.fill(String(nextHeight))
  await height.press("Enter")
  await panel.getByText(new RegExp(`^현재 .+ × ${nextHeight} px$`)).waitFor()
  await panel.getByRole("tab", { name: "메모", exact: true }).tap()
  assert.equal(await directions.getByRole("radio", { name: "왼쪽", exact: true }).isChecked(), true)
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0)

  assert.equal(await page.getByRole("button", { name: "전체 보기", exact: true }).count(), 0)
  assert.equal(await panel.isVisible(), true)
  assert.equal(await page.getByRole("button", { name: "확대", exact: true }).count(), 0)

  await panel.getByRole("button", { name: "이미지 속성 닫기", exact: true }).tap()
  await panel.waitFor({ state: "hidden" })
  await trigger.and(page.locator(":focus")).waitFor()
  const fit = page.getByRole("button", { name: "전체 보기", exact: true })
  await fit.tap()
  assert.equal(await fit.isVisible(), true)
})

for (const { viewport, touch } of [
  { viewport: { width: 1440, height: 460 }, touch: false },
  { viewport: { width: 320, height: 480 }, touch: true },
]) {
  test(`${viewport.width}px 속성 패널에서 메모 배경색 선택기를 화면 안에 열고 Escape로 닫는다`, async ({ openContext }) => {
    const { page } = await openEditor(openContext, viewport, touch)
    const color: Color = [220, 30, 40]
    await upload(page, [{ name: "appearance.png", color }])
    const bounds = await fitImage(page, color)
    if (touch) {
      await page.touchscreen.tap(center(bounds).x, center(bounds).y)
      await page.getByRole("button", { name: "이미지 속성", exact: true }).tap()
    } else {
      await page.mouse.dblclick(center(bounds).x, center(bounds).y)
    }
    const panel = inspectorPanel(page, touch)
    await panel.waitFor({ state: "visible" })
    if (touch) {
      await expandInspectorFrom(panel.getByRole("heading", { name: "appearance.png", exact: true }), panel)
      await panel.getByRole("tab", { name: "메모", exact: true }).tap()
    }
    const trigger = panel.getByRole("button", { name: "메모 배경색", exact: true })
    await trigger.scrollIntoViewIfNeeded()
    assert.match((await trigger.textContent()) ?? "", /#FFFFFF/i)
    await trigger.click()
    const picker = page.getByRole("dialog", { name: "메모 배경색", exact: true })
    await picker.waitFor({ state: "visible" })
    const [pickerBox, panelBox] = await Promise.all([picker.boundingBox(), panel.boundingBox()])
    assert.ok(pickerBox && panelBox)
    assert.ok(pickerBox.x >= 0 && pickerBox.x + pickerBox.width <= viewport.width)
    assert.ok(pickerBox.y >= 0 && pickerBox.y + pickerBox.height <= viewport.height)
    if (touch) {
      assert.equal(await panel.getByRole("dialog", { name: "메모 배경색", exact: true }).isVisible(), true)
      assert.equal(await panel.getByRole("tab", { name: "메모", exact: true }).isVisible(), false)
      assert.ok(pickerBox.y >= panelBox.y && pickerBox.y + pickerBox.height <= panelBox.y + panelBox.height)
    } else {
      assert.ok(pickerBox.x + pickerBox.width < panelBox.x, JSON.stringify({ viewport, pickerBox, panelBox }))
    }
    if (touch) {
      const code = picker.getByRole("textbox", { name: "색 코드", exact: true })
      await code.tap()
      await code.fill("#2A6BCD")
      await code.press("Enter")
      await picker.getByRole("button", { name: "메모 배경색 닫기", exact: true }).tap()
      await trigger.getByText("#2A6BCD", { exact: true }).waitFor()
      await trigger.tap()
      await picker.waitFor()
      assert.equal(await code.inputValue(), "#2A6BCD")
    }
    await page.keyboard.press("Escape")
    await picker.waitFor({ state: "hidden" })
    assert.equal(await panel.isVisible(), true)
    await trigger.and(page.locator(":focus")).waitFor()
  })
}

test("불투명도와 메모 배경색을 바꾸면 캔버스에 즉시 표시하고 다시 열어도 유지한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "appearance.png", color }])
  const bounds = await fitImage(page, color)
  await page.mouse.dblclick(center(bounds).x, center(bounds).y)
  const panel = page.getByRole("complementary", { name: "이미지 속성" })
  const opacity = panel.getByLabel("불투명도 (%)", { exact: true })
  assert.equal(await opacity.inputValue(), "100")
  await opacity.fill("50")
  await opacity.press("Enter")
  assert.equal(await opacity.inputValue(), "50")

  const trigger = panel.getByRole("button", { name: "메모 배경색", exact: true })
  await trigger.click()
  const picker = page.getByRole("dialog", { name: "메모 배경색", exact: true })
  const code = picker.getByRole("textbox", { name: "색 코드", exact: true })
  await code.fill("#2A6BCD")
  await code.press("Tab")
  await page.keyboard.press("Escape")
  await picker.waitFor({ state: "hidden" })
  await trigger.getByText(/#2A6BCD/i).waitFor()
  const note = await page.getByRole("button", { name: "메모 편집", exact: true }).boundingBox()
  assert.ok(note)
  await page.waitForFunction(({ image, note }) => {
    const canvas = document.querySelector('[role="region"][aria-label="캔버스"] canvas')
    if (!(canvas instanceof HTMLCanvasElement)) return false
    const context = canvas.getContext("2d")
    if (!context) return false
    const frame = canvas.getBoundingClientRect()
    const imagePixel = context.getImageData(Math.floor(image.x - frame.x), Math.floor(image.y - frame.y), 1, 1).data
    const notePixel = context.getImageData(Math.floor(note.x - frame.x), Math.floor(note.y - frame.y), 1, 1).data
    return Math.abs(imagePixel[0] - 220) <= 2 && Math.abs(imagePixel[1] - 30) <= 2 && Math.abs(imagePixel[2] - 40) <= 2 &&
      imagePixel[3] >= 120 && imagePixel[3] <= 136 &&
      notePixel[0] === 42 && notePixel[1] === 107 && notePixel[2] === 205 && notePixel[3] === 255
  }, { image: center(bounds), note: { x: note.x + note.width * 0.75, y: note.y + note.height * 0.75 } })

  await page.reload()
  const restoredBounds = await fitImage(page, color, 2)
  await page.mouse.dblclick(center(restoredBounds).x, center(restoredBounds).y)
  const reopened = page.getByRole("complementary", { name: "이미지 속성" })
  await reopened.waitFor({ state: "visible" })
  assert.equal(await reopened.getByLabel("불투명도 (%)", { exact: true }).inputValue(), "50")
  assert.match((await reopened.getByRole("button", { name: "메모 배경색", exact: true }).textContent()) ?? "", /#2A6BCD/i)
})

type SavedObjects = {
  assets: { id: string; name: string }[]
  placements: { id: string; assetId: string; name: string }[]
  memos: { id: string; placementId?: string }[]
  memoUpdates: { memoId: string }[]
}

async function savedObjects(page: Page): Promise<SavedObjects> {
  const projectId = new URL(page.url()).pathname.split("/").at(-1)
  assert.ok(projectId)
  return page.evaluate(async (id) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const transaction = database.transaction(["assets", "placements", "memos", "memoUpdates"])
      const all = <T>(store: string) => new Promise<T[]>((resolve, reject) => {
        const request: IDBRequest<T[]> = transaction.objectStore(store).getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      const [assets, placements, memos, memoUpdates] = await Promise.all([
        all<Asset>("assets"), all<Placement>("placements"), all<Memo>("memos"), all<MemoUpdate>("memoUpdates"),
      ])
      const projectPlacements = placements.filter((placement) => placement.projectId === id)
      const names = new Map(assets.filter((asset) => asset.projectId === id).map((asset) => [asset.id, asset.name ?? ""]))
      return {
        assets: assets.filter((asset) => asset.projectId === id).map((asset) => ({ id: asset.id, name: asset.name ?? "" })),
        placements: projectPlacements.map((placement) => ({ id: placement.id, assetId: placement.assetId,
          name: names.get(placement.assetId) ?? "" })),
        memos: memos.map((memo) => ({ id: memo.id, placementId: memo.placementId })),
        memoUpdates: memoUpdates.map((update) => ({ memoId: update.memoId })),
      }
    } finally {
      database.close()
    }
  }, projectId)
}

async function twoImagesWithMemo(page: Page, mobile = false) {
  const first: Image = { name: "first.png", color: [220, 30, 40] }
  const second: Image = { name: "second.png", color: [23, 129, 160] }
  await upload(page, [first])
  const memo = await openMemo(page, first.color)
  await memo.fill("첫 번째 이미지의 메모")
  await memo.press("Escape")
  await waitForMemoSave(page)
  await upload(page, [second])
  await imageBounds(page, second.color)
  if (!mobile) await waitForThumbnail(page, second.color)
  const saved = await savedObjects(page)
  assert.deepEqual(saved.placements.map(({ name }) => name).sort(), [first.name, second.name].sort())
  const firstPlacement = saved.placements.find(({ name }) => name === first.name)
  assert.ok(firstPlacement)
  const firstMemo = saved.memos.find(({ placementId }) => placementId === firstPlacement.id)
  assert.ok(firstMemo)
  assert.ok(saved.memoUpdates.some(({ memoId }) => memoId === firstMemo.id))
  return { first, second, firstPlacement, firstMemo }
}

async function selectFirstImage(page: Page, image: Image) {
  const bounds = await imageBounds(page, image.color)
  await page.mouse.click(bounds.firstX + 4, bounds.firstY + 4)
  await waitForThumbnail(page, image.color)
}

test("손상된 이미지만 선택하면 객체를 추가하지 않고 같은 파일 선택에서 다시 추가할 수 있다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "편집용 ZIP 저장", exact: true }).click()
  await download
  await page.getByRole("status").getByText("편집용 ZIP 다운로드를 요청했습니다.", { exact: true }).waitFor()
  const damaged = { name: "repair.png", mimeType: "image/png", buffer: Buffer.from("damaged image") }
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "이미지 추가", exact: true }).click()
  await (await chooser).setFiles([damaged])

  await page.getByRole("status").getByText("이미지를 불러오지 못했습니다.", { exact: true }).waitFor()
  assert.equal(await page.getByRole("status").filter({ hasText: "편집용 ZIP 다운로드를 요청했습니다." }).count(), 0)
  assert.equal(await page.getByRole("region", { name: "캔버스" }).getByText("캔버스에 이미지가 없습니다.").isVisible(), true)
  assert.deepEqual((await savedObjects(page)).placements, [])

  const color: Color = [144, 65, 185]
  await upload(page, [{ name: damaged.name, color }])
  await imageBounds(page, color)
  assert.deepEqual((await savedObjects(page)).placements.map(({ name }) => name), [damaged.name])
})

for (const damagedFirst of [true, false]) {
  test(`${damagedFirst ? "첫" : "마지막"} 파일이 손상되면 정상 이미지만 선택하고 다시 열어도 유지한다`, async ({ openContext }) => {
    const { page } = await openEditor(openContext, { width: 1440, height: 900 })
    const color: Color = [28, 134, 207]
    const valid = (await imageFiles(page, [{ name: "saved.png", color }]))[0]
    const damaged = { name: "damaged.png", mimeType: "image/png", buffer: Buffer.from("damaged image") }
    const chooser = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "이미지 추가", exact: true }).click()
    await (await chooser).setFiles(damagedFirst ? [damaged, valid] : [valid, damaged])

    await page.getByRole("status").getByText("일부 이미지를 불러오지 못했습니다.", { exact: true }).waitFor()
    await imageBounds(page, color)
    const panel = page.getByRole("complementary", { name: "이미지 속성" })
    if (!await panel.isVisible()) await page.getByRole("button", { name: "이미지 속성", exact: true }).click()
    await panel.getByRole("heading", { name: valid.name, exact: true }).waitFor()
    assert.deepEqual((await savedObjects(page)).placements.map(({ name }) => name), [valid.name])

    await page.getByRole("link", { name: "프로젝트 목록", exact: true }).click()
    await page.getByRole("list", { name: "프로젝트 목록" })
      .getByRole("link", { name: "제목 없는 프로젝트", exact: true }).click()
    await page.waitForURL("**/projects/*")
    const bounds = await imageBounds(page, color)
    await page.mouse.click(center(bounds).x, center(bounds).y)
    await panel.getByRole("heading", { name: valid.name, exact: true }).waitFor()
    assert.deepEqual((await savedObjects(page)).placements.map(({ name }) => name), [valid.name])
  })
}

async function expectFirstImageDeleted(page: Page, first: Image, firstId: string, memoId: string, second: Image) {
  const saved = await savedObjects(page)
  assert.deepEqual(saved.placements.map(({ name }) => name), [second.name])
  assert.equal(saved.placements.some(({ id }) => id === firstId), false)
  assert.deepEqual(saved.assets.map(({ name }) => name), [second.name])
  assert.equal(saved.memos.some(({ id }) => id === memoId), false)
  assert.equal(saved.memoUpdates.some(({ memoId: id }) => id === memoId), false)
  await imageBounds(page, second.color)
  await page.waitForFunction((target) => {
    const scene = window.readEditorScene?.()
    if (!scene) return false
    const pixels = scene.context.getImageData(0, 0, scene.reference.width, scene.reference.height).data
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] === target[0] && pixels[index + 1] === target[1] && pixels[index + 2] === target[2]) return false
    }
    return true
  }, first.color)
}

async function expectSecondImageDeleted(page: Page, first: Image, second: Image, memoId: string) {
  const saved = await savedObjects(page)
  assert.deepEqual(saved.placements.map(({ name }) => name), [first.name])
  assert.deepEqual(saved.assets.map(({ name }) => name), [first.name])
  assert.equal(saved.memos.some(({ id }) => id === memoId), true)
  assert.equal(saved.memoUpdates.some(({ memoId: id }) => id === memoId), true)
  await imageBounds(page, first.color)
  await paintedFrame(page)
  await page.waitForFunction((target) => {
    const scene = window.readEditorScene?.()
    if (!scene) return false
    const pixels = scene.context.getImageData(0, 0, scene.reference.width, scene.reference.height).data
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] === target[0] && pixels[index + 1] === target[1] && pixels[index + 2] === target[2]) return false
    }
    return true
  }, second.color)
}

for (const input of ["버튼", "Delete"] as const) {
  test(`데스크톱에서 ${input === "버튼" ? "속성 버튼으로" : "Delete 키로"} 선택한 객체와 메모를 삭제하고 다른 이미지를 유지한다`, async ({ openContext }) => {
    const { page } = await openEditor(openContext, { width: 1440, height: 900 })
    const { first, second, firstPlacement, firstMemo } = await twoImagesWithMemo(page)
    await selectFirstImage(page, first)
    const panel = page.getByRole("complementary", { name: "이미지 속성" })
    await panel.waitFor({ state: "visible" })
    await panel.getByText(first.name, { exact: true }).waitFor()
    if (input === "버튼") {
      await panel.getByRole("button", { name: "객체 삭제", exact: true }).click()
    } else {
      await page.getByLabel("캔버스 작업 영역", { exact: true }).focus()
      await page.keyboard.press("Delete")
    }
    await panel.waitFor({ state: "hidden" })
    await page.getByLabel("캔버스 작업 영역", { exact: true }).and(page.locator(":focus")).waitFor()
    await expectFirstImageDeleted(page, first, firstPlacement.id, firstMemo.id, second)
    await page.reload()
    await expectFirstImageDeleted(page, first, firstPlacement.id, firstMemo.id, second)
    const remaining = center(await fitImage(page, second.color))
    await page.mouse.click(remaining.x, remaining.y)
    await waitForThumbnail(page, second.color)
  })
}

test("모바일 속성에서 선택된 객체를 삭제하면 작업면으로 초점이 복귀한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const { first, second, firstMemo } = await twoImagesWithMemo(page, true)
  const panel = inspectorPanel(page, true)
  if (!await panel.isVisible()) await page.getByRole("button", { name: "이미지 속성", exact: true }).tap()
  await panel.getByText(second.name, { exact: true }).waitFor()
  await expandInspectorFrom(panel.getByRole("heading", { name: second.name, exact: true }), panel)
  await panel.getByRole("tab", { name: "이미지", exact: true }).tap()
  const remove = panel.getByRole("button", { name: "객체 삭제", exact: true })
  await remove.scrollIntoViewIfNeeded()
  await panel.getByText(second.name, { exact: true }).waitFor()
  await remove.tap()
  await panel.waitFor({ state: "hidden" })
  await page.getByLabel("캔버스 작업 영역", { exact: true }).and(page.locator(":focus")).waitFor()
  await expectSecondImageDeleted(page, first, second, firstMemo.id)
  await page.reload()
  await expectSecondImageDeleted(page, first, second, firstMemo.id)
})

test("선택이 없거나 제목과 메모를 편집할 때 Delete는 객체를 삭제하지 않는다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const { first, second } = await twoImagesWithMemo(page)
  const before = await savedObjects(page)
  const bounds = await imageBounds(page, first.color)
  await page.mouse.click(bounds.left - 16, bounds.top)
  await page.getByLabel("캔버스 작업 영역", { exact: true }).focus()
  await page.keyboard.press("Delete")
  assert.deepEqual((await savedObjects(page)).placements, before.placements)

  await selectFirstImage(page, first)
  await page.getByRole("button", { name: "프로젝트 제목 수정", exact: true }).click()
  const title = page.getByRole("textbox", { name: "프로젝트 제목", exact: true })
  await title.fill("제목 삭제 검증")
  await title.evaluate((input: HTMLInputElement) => input.setSelectionRange(0, 0))
  await title.press("Delete")
  assert.equal(await title.inputValue(), "목 삭제 검증")
  assert.deepEqual((await savedObjects(page)).placements, before.placements)
  await title.press("Enter")

  const memo = await openMemo(page, second.color)
  await memo.fill("메모 삭제 검증")
  await memo.evaluate((input: HTMLTextAreaElement) => input.setSelectionRange(0, 0))
  await memo.press("Delete")
  assert.equal(await memo.inputValue(), "모 삭제 검증")
  assert.deepEqual((await savedObjects(page)).placements, before.placements)
  await memo.press("Escape")
  await page.reload()
  await imageBounds(page, first.color)
  await imageBounds(page, second.color)
})

test("배치 삭제 트랜잭션이 중단되면 이미지와 메모를 보존하고 다시 삭제할 수 있다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 1440, height: 900 })
  const { first, second, firstPlacement, firstMemo } = await twoImagesWithMemo(page)
  await selectFirstImage(page, first)
  const interrupted = await page.evaluateHandle((targetId) => {
    const state = { interrupted: false }
    const original = IDBObjectStore.prototype.delete
    IDBObjectStore.prototype.delete = function (key: IDBValidKey | IDBKeyRange) {
      const request = original.call(this, key)
      if (!state.interrupted && this.name === "placements" && key === targetId) {
        state.interrupted = true
        IDBObjectStore.prototype.delete = original
        request.addEventListener("success", () => this.transaction.abort(), { once: true })
      }
      return request
    }
    return state
  }, firstPlacement.id)
  const panel = page.getByRole("complementary", { name: "이미지 속성" })
  const remove = panel.getByRole("button", { name: "객체 삭제", exact: true })
  try {
    await remove.click()
    await page.getByRole("alert").filter({ hasText: /삭제/ }).waitFor()
    assert.equal((await interrupted.jsonValue()).interrupted, true)
    await waitForThumbnail(page, first.color)
    const saved = await savedObjects(page)
    assert.deepEqual(saved.placements.map(({ name }) => name).sort(), [first.name, second.name].sort())
    assert.ok(saved.memos.some(({ id }) => id === firstMemo.id))
    assert.ok(saved.memoUpdates.some(({ memoId }) => memoId === firstMemo.id))

    const observer = await context.newPage()
    await observer.goto(page.url())
    await imageBounds(observer, first.color)
    await imageBounds(observer, second.color)
    const observed = await savedObjects(observer)
    assert.deepEqual(observed, saved)

    await remove.click()
    await panel.waitFor({ state: "hidden" })
    await page.getByLabel("캔버스 작업 영역", { exact: true }).and(page.locator(":focus")).waitFor()
    await observer.reload()
    await expectFirstImageDeleted(observer, first, firstPlacement.id, firstMemo.id, second)
  } finally {
    await interrupted.dispose()
  }
})
