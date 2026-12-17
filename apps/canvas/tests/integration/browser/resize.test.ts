import assert from "node:assert/strict"
import type { Page } from "@playwright/test"
import { expect, test, type OpenContext } from "../../support/playwright/fixtures.ts"
import {
  findCanvasColorBounds,
  hasCanvasColor,
  readCanvasPixelAt,
  rectCenter,
} from "../../support/playwright/canvas-probe.ts"
import { fitCanvasView, openNewEditor, waitForInputValue } from "../../support/playwright/controls.ts"
import { readDownloadBytes, readZipManifest, saveArchiveZip } from "../../support/playwright/downloads.ts"
import { uploadImagesViaChooser, type RgbColor } from "../../support/playwright/image-assets.ts"
import { paintedFrame } from "../../support/playwright/timing.ts"

const original = { width: 320, height: 240 }
const color = [18, 131, 41] as const
const memoColor = [255, 255, 255] as const

type SavedPlacement = {
  id: string
  x: number
  y: number
  width: number
  height: number
  keepRatio?: boolean
  registrationOrder?: number
  label?: string
  groupId?: string
}

type SavedMemo = {
  id: string
  x?: number
  y?: number
  width: number
  height: number
  fontSize?: number
}

type SavedManifest = {
  version: number
  placements: SavedPlacement[]
  groups?: unknown[]
  memos: SavedMemo[]
}

async function canvasBox(page: Page) {
  const canvas = page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas").first()
  await canvas.waitFor({ state: "visible" })
  const box = await canvas.boundingBox()
  assert.ok(box)
  return box
}

async function renderedBounds(page: Page, targetColor: RgbColor = color) {
  await paintedFrame(page)
  const bounds = await findCanvasColorBounds(page, targetColor, { tolerance: 0 })
  return {
    left: bounds.x,
    right: bounds.x + bounds.width - 1,
    top: bounds.y,
    bottom: bounds.y + bounds.height - 1,
  }
}

async function fittedObject(page: Page, targetColor: RgbColor = color) {
  await findCanvasColorBounds(page, targetColor, { tolerance: 0 })
  const clearButton = page.getByRole("button", { name: "선택 해제", exact: true })
  const wasSelected = await clearButton.isVisible()
  if (wasSelected) {
    await clearButton.tap()
  }
  await fitCanvasView(page, wasSelected)
  const bounds = await renderedBounds(page, targetColor)
  if (wasSelected) {
    const centerX = (bounds.left + bounds.right) / 2
    const centerY = (bounds.top + bounds.bottom) / 2
    await page.touchscreen.tap(centerX, centerY)
    return renderedBounds(page, targetColor)
  }
  return bounds
}

async function readAccentColor(page: Page): Promise<RgbColor> {
  return page.evaluate((): readonly [number, number, number] => {
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()
    const sample = document.createElement("canvas")
    sample.width = 1
    sample.height = 1
    const sampleContext = sample.getContext("2d")
    if (!sampleContext) throw new Error("Canvas 2D is unavailable")
    sampleContext.fillStyle = accent
    sampleContext.fillRect(0, 0, 1, 1)
    const pixel = sampleContext.getImageData(0, 0, 1, 1).data
    return [pixel[0], pixel[1], pixel[2]]
  })
}

async function waitForSelection(page: Page, selected: boolean) {
  const accent = await readAccentColor(page)
  await expect.poll(() => hasCanvasColor(page, accent, { tolerance: 0 })).toBe(selected)
}

async function drag(
  page: Page,
  x: number,
  y: number,
  dx: number,
  dy: number,
  cancel = false,
  targetColor: RgbColor = color,
) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 10 })
  const during = await renderedBounds(page, targetColor)
  if (cancel) {
    await page.getByLabel("캔버스 작업 영역", { exact: true }).evaluate((node) => {
      node.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 1, pointerType: "mouse" }))
    })
  }
  await page.mouse.up()
  return during
}

async function openResizeProject(openContext: OpenContext, touch = false) {
  const { context, page } = await openNewEditor(openContext, { mobile: touch })
  await uploadImagesViaChooser(
    page,
    [{ name: "resize.png", color, width: original.width, height: original.height }],
    { touch },
  )
  return { context, page }
}

async function downloadProject(page: Page) {
  const compact = await page.getByRole("button", { name: "파일 메뉴", exact: true }).isVisible()
  const { filename, bytes } = await saveArchiveZip(page, { compact })
  return { name: filename, bytes }
}

async function savedGeometry(page: Page): Promise<SavedManifest> {
  const { bytes } = await downloadProject(page)
  const parsed = await readZipManifest<unknown>(bytes)
  assert.ok(
    parsed && typeof parsed === "object"
    && "version" in parsed && typeof parsed.version === "number"
    && "placements" in parsed && Array.isArray(parsed.placements)
    && "memos" in parsed && Array.isArray(parsed.memos),
  )
  return parsed as SavedManifest
}

test("resize handles keep the last preview outside the square and discard cancelled changes", async ({ openContext }) => {
  const { page } = await openResizeProject(openContext)

  let start = await fittedObject(page)
  await waitForSelection(page, true)
  for (let attempt = 0; attempt < 4; attempt++) {
    await page.mouse.click(start.left - 20, (start.top + start.bottom) / 2)
    await waitForSelection(page, false)
    start = await renderedBounds(page)
    await page.mouse.click((start.left + start.right) / 2, (start.top + start.bottom) / 2)
    await waitForSelection(page, true)
    start = await renderedBounds(page)
  }

  const edge = await drag(page, start.right + 2, (start.top + start.bottom) / 2, 64, 25)
  assert.ok(edge.right - edge.left > start.right - start.left)
  assert.deepEqual(await renderedBounds(page), edge)

  const corner = await drag(page, edge.right + 2, edge.top - 1, 44, -35)
  assert.ok(corner.right - corner.left > edge.right - edge.left)
  assert.ok(corner.top < edge.top)
  assert.deepEqual(await renderedBounds(page), corner)

  const cancelled = await drag(page, corner.right + 2, (corner.top + corner.bottom) / 2, 60, 25, true)
  assert.ok(cancelled.right - cancelled.left > corner.right - corner.left)
  assert.deepEqual(await renderedBounds(page), corner)

  await page.reload()
  const saved = await fittedObject(page)
  await page.mouse.click((saved.left + saved.right) / 2, (saved.top + saved.bottom) / 2)
  const restored = await renderedBounds(page)
  assert.ok(Math.abs((restored.right - restored.left) - (corner.right - corner.left)) <= 2)
  assert.ok(Math.abs((restored.bottom - restored.top) - (corner.bottom - corner.top)) <= 2)

  const originalProject = page.url()
  const { name, bytes } = await downloadProject(page)

  await page.getByRole("link", { name: "프로젝트 목록" }).click()
  await page.waitForURL("/")
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).click()
  await (await chooser).setFiles({ name, mimeType: "application/zip", buffer: bytes })
  await page.getByRole("dialog", { name: "프로젝트 불러오기" }).getByRole("button", { name: "불러오기", exact: true }).click()
  await page.waitForURL("**/projects/*")
  assert.notEqual(page.url(), originalProject)

  const fittedImport = await fittedObject(page)
  await page.mouse.click((fittedImport.left + fittedImport.right) / 2, (fittedImport.top + fittedImport.bottom) / 2)
  const imported = await renderedBounds(page)
  assert.ok(Math.abs((imported.right - imported.left) - (restored.right - restored.left)) <= 2)
  assert.ok(Math.abs((imported.bottom - imported.top) - (restored.bottom - restored.top)) <= 2)
})

test("모바일에서 이미지 조절 도중 핀치로 전환하면 캔버스만 확대하고 배치는 저장하지 않는다", async ({ openContext }) => {
  const { context, page } = await openResizeProject(openContext, true)
  const originalFrame = await fittedObject(page)
  await waitForSelection(page, true)
  const session = await context.newCDPSession(page)
  const centerX = Math.round((originalFrame.left + originalFrame.right) / 2)
  const centerY = Math.round((originalFrame.top + originalFrame.bottom) / 2)
  const left = { id: 1, x: centerX - 70, y: centerY }
  const right = { id: 2, x: centerX + 70, y: centerY }
  let saved: SavedManifest
  let beforeWidth: number
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [left, right] })
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ ...left, x: left.x + 20 }, { ...right, x: right.x - 20 }],
    })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    const image = await renderedBounds(page)
    saved = await savedGeometry(page)
    beforeWidth = image.right - image.left
    assert.ok(beforeWidth < originalFrame.right - originalFrame.left)
    const x = image.right + 10
    const y = Math.round((image.top + image.bottom) / 2)
    const first = { x, y, id: 1 }
    const dragged = { ...first, x: x + 24 }
    const second = { x: x - 72, y, id: 2 }

    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [first] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...first, x: x + 10 }] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [dragged] })
    const preview = await renderedBounds(page)
    assert.ok(preview.right > image.right + 15)

    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [dragged, second] })
    const spread = [{ ...dragged, x: dragged.x + 8 }, { ...second, x: second.x - 30 }]
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: spread })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  } finally {
    await session.detach()
  }
  const enlarged = await renderedBounds(page)
  assert.ok(enlarged.right - enlarged.left > beforeWidth)
  await waitForSelection(page, true)
  assert.deepEqual(await savedGeometry(page), saved)
  assert.deepEqual(await fittedObject(page), originalFrame)

  await page.reload()
  await fittedObject(page)
  assert.deepEqual(await savedGeometry(page), saved)
})

test("캔버스에서 크기 저장이 실패하면 닫힌 상세 패널 밖에서 알리고 다시 조절한 값을 내보낸다", async ({ openContext }) => {
  const { page } = await openResizeProject(openContext)
  const start = await fittedObject(page)
  await waitForSelection(page, true)
  const baseline = await savedGeometry(page)
  const restore = await page.evaluateHandle(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      const request = put.call(this, value, key)
      if (this.name === "placements") {
        request.addEventListener("success", () => this.transaction.abort(), { once: true })
      }
      return request
    }
    return () => { IDBObjectStore.prototype.put = put }
  })

  const label = "이미지 배치를 저장하지 못했습니다."
  const failure = page.getByRole("alert").filter({ hasText: label })
  const resize = () => drag(page, start.right + 2, (start.top + start.bottom) / 2, 32, 0)
  try {
    const preview = await resize()
    assert.ok(preview.right > start.right)
    assert.equal(await page.getByRole("complementary", { name: "이미지 상세", exact: true }).isVisible(), false)
    await failure.waitFor()
    assert.deepEqual(await renderedBounds(page), start)
    assert.deepEqual(await savedGeometry(page), baseline)
  } finally {
    await restore.evaluate((restorePut) => restorePut())
    await restore.dispose()
  }

  await resize()
  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    panel.getByRole("button", { name: "이미지 저장", exact: true }).click(),
  ])
  assert.match(download.suggestedFilename(), /\.nwlee\.png$/)
  const png = await readDownloadBytes(download)
  const width = original.width + 32
  assert.equal(png.readUInt32BE(16), width + 64)
  await panel.getByRole("button", { name: "이미지 내보내기 닫기" }).click()
  await failure.waitFor({ state: "hidden" })
  const { placements, memos } = await savedGeometry(page)
  assert.deepEqual(memos, baseline.memos)
  assert.equal(placements[0].width, width)
})

test("독립 메모는 오른쪽, 아래쪽, 오른쪽 아래 조절점으로 크기를 바꾸고 새로고침과 ZIP v3에 유지한다", async ({ openContext }) => {
  const { page } = await openResizeProject(openContext)
  await page.getByRole("button", { name: "메모 추가", exact: true }).click()
  await fittedObject(page, memoColor)
  assert.equal(await page.getByLabel("확대율", { exact: true }).textContent(), "100%")

  const baseline = await savedGeometry(page)
  assert.equal(baseline.version, 3)
  assert.equal(baseline.memos.length, 1)
  const initialMemo = baseline.memos[0]
  const initialImage = {
    x: baseline.placements[0].x,
    y: baseline.placements[0].y,
    width: baseline.placements[0].width,
    height: baseline.placements[0].height,
  }

  let box = await renderedBounds(page, memoColor)
  await page.mouse.click((box.left + box.right) / 2, (box.top + box.bottom) / 2)
  await waitForSelection(page, true)

  await drag(page, box.right + 1, (box.top + box.bottom) / 2, 40, 0, false, memoColor)
  const afterEast = await savedGeometry(page)
  assert.equal(afterEast.memos[0].width, initialMemo.width + 40)
  assert.equal(afterEast.memos[0].height, initialMemo.height)

  box = await renderedBounds(page, memoColor)
  await drag(page, (box.left + box.right) / 2, box.bottom + 1, 0, 36, false, memoColor)
  const afterSouth = await savedGeometry(page)
  assert.equal(afterSouth.memos[0].width, initialMemo.width + 40)
  assert.equal(afterSouth.memos[0].height, initialMemo.height + 36)

  box = await renderedBounds(page, memoColor)
  await drag(page, box.right + 1, box.bottom + 1, 24, 20, false, memoColor)
  const afterCorner = await savedGeometry(page)
  assert.equal(afterCorner.memos[0].width, initialMemo.width + 64)
  assert.equal(afterCorner.memos[0].height, initialMemo.height + 56)
  assert.deepEqual({
    x: afterCorner.placements[0].x,
    y: afterCorner.placements[0].y,
    width: afterCorner.placements[0].width,
    height: afterCorner.placements[0].height,
  }, initialImage)

  await page.reload()
  const restored = await savedGeometry(page)
  assert.equal(restored.version, 3)
  assert.equal(restored.memos[0].width, initialMemo.width + 64)
  assert.equal(restored.memos[0].height, initialMemo.height + 56)
})

test("메모 글자 크기는 유효한 정수를 편집과 ZIP v3에 반영하고 범위를 벗어난 입력을 안내한다", async ({ openContext }) => {
  const { page } = await openResizeProject(openContext)
  await page.getByRole("button", { name: "메모 추가", exact: true }).click()
  const memoTray = page.getByRole("toolbar", { name: "메모 도구", exact: true })
  await memoTray.getByRole("button", { name: "상세", exact: true }).click()
  const panel = page.getByRole("complementary", { name: "메모 상세", exact: true })
  await panel.waitFor({ state: "visible" })
  const input = panel.getByRole("spinbutton", { name: "메모 글자 크기 (px)", exact: true })
  assert.equal(await input.inputValue(), "16")

  await input.fill("8")
  await input.press("Enter")
  await panel.getByRole("alert").filter({ hasText: "12px 이상 48px 이하의 정수를 입력해 주세요." }).waitFor()
  assert.equal(await input.inputValue(), "16")

  for (const { value, key, expected } of [
    { value: "24", key: "Enter", expected: 24 },
    { value: "48", key: "Tab", expected: 48 },
  ]) {
    await input.fill(value)
    await input.press(key)
    await waitForInputValue(input, String(expected))
    const stored = await savedGeometry(page)
    assert.equal(stored.version, 3)
    assert.equal(stored.memos.length, 1)
    assert.equal(stored.memos[0].fontSize, expected)
  }

  await panel.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await memoTray.getByRole("button", { name: "메모 편집", exact: true }).click()
  const memo = page.getByRole("textbox", { name: "메모", exact: true })
  await memo.waitFor({ state: "visible" })
  assert.equal(await memo.evaluate((field) => getComputedStyle(field).fontSize), "48px")
})

test("free resizing the right edge preserves a height edit saved from another tab", async ({ openContext }) => {
  const { context, page } = await openResizeProject(openContext)
  const inspector = page.getByRole("complementary", { name: "이미지 상세", exact: true })
  const first = await fittedObject(page)
  await page.mouse.dblclick((first.left + first.right) / 2, (first.top + first.bottom) / 2)
  await inspector.waitFor({ state: "visible" })
  const keepRatio = inspector.getByRole("checkbox", { name: "비율 유지", exact: true })
  assert.equal(await keepRatio.isChecked(), true)
  await keepRatio.click()
  assert.equal(await keepRatio.isChecked(), false)

  const secondTab = await context.newPage()
  await secondTab.goto(page.url())
  const second = await fittedObject(secondTab)
  await secondTab.mouse.dblclick((second.left + second.right) / 2, (second.top + second.bottom) / 2)
  const remoteInspector = secondTab.getByRole("complementary", { name: "이미지 상세", exact: true })
  await remoteInspector.waitFor({ state: "visible" })
  const remoteKeepRatio = remoteInspector.getByRole("checkbox", { name: "비율 유지", exact: true })
  assert.equal(await remoteKeepRatio.isChecked(), false)

  const dragDistance = 64
  const updatedHeight = original.height + 70
  const endWidth = original.width + dragDistance
  const edgeX = first.right + 2
  const edgeY = (first.top + first.bottom) / 2
  await page.mouse.move(edgeX, edgeY)
  await page.mouse.down()
  await page.mouse.move(edgeX + dragDistance, edgeY, { steps: 6 })
  const resized = await renderedBounds(page)
  assert.ok(resized.right - resized.left > first.right - first.left)

  const localWidth = inspector.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const localHeight = inspector.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })
  const remoteWidth = remoteInspector.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const remoteHeight = remoteInspector.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })

  await remoteHeight.fill(String(updatedHeight))
  await remoteHeight.press("Enter")
  await waitForInputValue(localHeight, String(updatedHeight))
  await page.mouse.up()

  await waitForInputValue(localWidth, String(endWidth))
  await waitForInputValue(remoteWidth, String(endWidth))
  assert.equal(await remoteHeight.inputValue(), String(updatedHeight))

  await page.reload()
  const saved = await fittedObject(page)
  await page.mouse.dblclick((saved.left + saved.right) / 2, (saved.top + saved.bottom) / 2)
  await waitForInputValue(localWidth, String(endWidth))
  await waitForInputValue(localHeight, String(updatedHeight))
})

test("데스크톱 확대 축소와 화면 이동에서 확대율 출력이 갱신된다", async ({ openContext }) => {
  const { page } = await openResizeProject(openContext)
  const before = await fittedObject(page)
  const zoomOutput = page.getByLabel("확대율", { exact: true })
  assert.equal(await zoomOutput.textContent(), "100%")

  await page.getByRole("button", { name: "확대", exact: true }).click()
  await expect(zoomOutput).toHaveText("125%")
  const zoomedIn = await renderedBounds(page)
  assert.ok((zoomedIn.right - zoomedIn.left) > (before.right - before.left))

  await page.getByRole("button", { name: "축소", exact: true }).click()
  await expect(zoomOutput).toHaveText("100%")

  await page.getByRole("radio", { name: "화면 이동", exact: true }).click()
  const beforePan = await renderedBounds(page)
  const stageBox = await canvasBox(page)
  const start = rectCenter(stageBox)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 80, start.y + 40, { steps: 6 })
  await page.mouse.up()
  const afterPan = await renderedBounds(page)
  assert.ok(afterPan.left > beforePan.left + 40)
  assert.ok(afterPan.top > beforePan.top + 20)
  assert.equal(await zoomOutput.textContent(), "100%")

  await fitCanvasView(page)
  const refitted = await renderedBounds(page)
  assert.ok(Math.abs(refitted.left - before.left) <= 2)
  assert.equal(await zoomOutput.textContent(), "100%")
})

test("HiDPI 배율 2 환경에서 캔버스 색상 좌표 탐색으로 이미지를 선택하고 이동해도 페이지 스크롤이 생기지 않는다", async ({ openContext }) => {
  const targetColor: RgbColor = [42, 158, 96]
  const { page } = await openNewEditor(openContext, {
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
  })
  await uploadImagesViaChooser(page, [
    { name: "hidpi.png", color: targetColor, width: 160, height: 100 },
  ])
  await findCanvasColorBounds(page, targetColor)
  await fitCanvasView(page)
  await paintedFrame(page)

  const before = await findCanvasColorBounds(page, targetColor)
  const center = rectCenter(before)
  await page.mouse.move(center.x, center.y)
  await page.mouse.down()
  await page.mouse.move(center.x + 180, center.y + 120, { steps: 10 })
  await page.mouse.up()
  await paintedFrame(page)

  const after = await findCanvasColorBounds(page, targetColor)
  const movedX = after.x - before.x
  const movedY = after.y - before.y
  assert.ok(Math.abs(movedX - 180) <= 8)
  assert.ok(Math.abs(movedY - 120) <= 8)

  const scrollMetrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
  }))
  assert.equal(scrollMetrics.scrollWidth, scrollMetrics.clientWidth)
  assert.equal(scrollMetrics.scrollHeight, scrollMetrics.clientHeight)
})

type FrameBoundsSample = {
  found: boolean
  leftRatio: number
  rightRatio: number
  topRatio: number
  bottomRatio: number
}

function parseHexRgb(hex: string): readonly [number, number, number] {
  const digits = hex.trim().replace(/^#/, "")
  assert.equal(digits.length, 6)
  return [
    Number.parseInt(digits.slice(0, 2), 16),
    Number.parseInt(digits.slice(2, 4), 16),
    Number.parseInt(digits.slice(4, 6), 16),
  ]
}

async function holdReadWriteCommits(page: Page) {
  return page.evaluateHandle(() => {
    const originalAddEventListener = IDBTransaction.prototype.addEventListener
    const queued: (() => void)[] = []
    let holding = true
    let heldCount = 0

    IDBTransaction.prototype.addEventListener = function (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) {
      const isReadWriteComplete = (this.mode === "readwrite") && (type === "complete")
      if (isReadWriteComplete && (typeof listener === "function")) {
        return originalAddEventListener.call(
          this,
          type,
          (event) => {
            if (!holding) {
              listener.call(this, event)
              return
            }
            heldCount += 1
            queued.push(() => listener.call(this, event))
          },
          options,
        )
      }
      return originalAddEventListener.call(this, type, listener, options)
    }

    function release() {
      holding = false
      while (queued.length > 0) {
        const next = queued.shift()
        next?.()
      }
    }

    function restore() {
      IDBTransaction.prototype.addEventListener = originalAddEventListener
      release()
    }

    return {
      readHeldCount: () => heldCount,
      release,
      restore,
    }
  })
}

async function startCanvasBoundsMonitor(page: Page, targetColor: RgbColor) {
  return page.evaluateHandle((rgb: readonly [number, number, number]) => {
    const selector = '[role="region"][aria-label="캔버스"] canvas'
    const samples: FrameBoundsSample[] = []
    let active = true
    let frameId = 0

    function sampleFrame() {
      const layers = document.querySelectorAll<HTMLCanvasElement>(selector)
      const reference = layers[0]
      if (!reference) {
        samples.push({ found: false, leftRatio: 0, rightRatio: 0, topRatio: 0, bottomRatio: 0 })
        return
      }
      const hasEmptyCanvas = (reference.width === 0) || (reference.height === 0)
      if (hasEmptyCanvas) {
        samples.push({ found: false, leftRatio: 0, rightRatio: 0, topRatio: 0, bottomRatio: 0 })
        return
      }
      const width = reference.width
      const height = reference.height
      const buffer = document.createElement("canvas")
      buffer.width = width
      buffer.height = height
      const context = buffer.getContext("2d", { willReadFrequently: true })
      if (!context) {
        samples.push({ found: false, leftRatio: 0, rightRatio: 0, topRatio: 0, bottomRatio: 0 })
        return
      }
      for (const layer of layers) {
        if ((layer.width > 0) && (layer.height > 0)) {
          context.drawImage(layer, 0, 0, width, height)
        }
      }
      const { data } = context.getImageData(0, 0, width, height)
      let left = width
      let right = -1
      let top = height
      let bottom = -1
      for (let y = 0; y < height; y += 1) {
        const rowOffset = y * width
        for (let x = 0; x < width; x += 1) {
          const offset = (rowOffset + x) * 4
          if (data[offset] !== rgb[0]) continue
          if (data[offset + 1] !== rgb[1]) continue
          if (data[offset + 2] !== rgb[2]) continue
          if (data[offset + 3] < 250) continue
          if (x < left) left = x
          if (x > right) right = x
          if (y < top) top = y
          if (y > bottom) bottom = y
        }
      }
      if ((right < left) || (bottom < top)) {
        samples.push({ found: false, leftRatio: 0, rightRatio: 0, topRatio: 0, bottomRatio: 0 })
        return
      }
      samples.push({
        found: true,
        leftRatio: left / width,
        rightRatio: right / width,
        topRatio: top / height,
        bottomRatio: bottom / height,
      })
    }

    function tick() {
      if (!active) return
      sampleFrame()
      frameId = requestAnimationFrame(tick)
    }

    frameId = requestAnimationFrame(tick)
    return {
      stop: () => {
        active = false
        cancelAnimationFrame(frameId)
        return samples
      },
    }
  }, targetColor)
}

async function startCanvasPresenceMonitor(page: Page, targetColors: readonly RgbColor[]) {
  return page.evaluateHandle((colors: readonly (readonly [number, number, number])[]) => {
    const selector = '[role="region"][aria-label="캔버스"] canvas'
    const frames: boolean[] = []
    let active = true
    let frameId = 0

    function checkFrame() {
      const layers = document.querySelectorAll<HTMLCanvasElement>(selector)
      const reference = layers[0]
      if (!reference) {
        frames.push(false)
        return
      }
      const hasEmptyCanvas = (reference.width === 0) || (reference.height === 0)
      if (hasEmptyCanvas) {
        frames.push(false)
        return
      }
      const width = reference.width
      const height = reference.height
      const buffer = document.createElement("canvas")
      buffer.width = width
      buffer.height = height
      const context = buffer.getContext("2d", { willReadFrequently: true })
      if (!context) {
        frames.push(false)
        return
      }
      for (const layer of layers) {
        if ((layer.width > 0) && (layer.height > 0)) {
          context.drawImage(layer, 0, 0, width, height)
        }
      }
      const { data } = context.getImageData(0, 0, width, height)
      const seen = colors.map(() => false)
      let remaining = colors.length
      for (let offset = 0; offset < data.length; offset += 4) {
        if (data[offset + 3] < 250) continue
        const red = data[offset]
        const green = data[offset + 1]
        const blue = data[offset + 2]
        for (let index = 0; index < colors.length; index += 1) {
          if (seen[index]) continue
          const target = colors[index]
          const matchesRedGreen = (red === target[0]) && (green === target[1])
          if (matchesRedGreen && (blue === target[2])) {
            seen[index] = true
            remaining -= 1
            if (remaining === 0) {
              frames.push(true)
              return
            }
          }
        }
      }
      frames.push(remaining === 0)
    }

    function tick() {
      if (!active) return
      checkFrame()
      frameId = requestAnimationFrame(tick)
    }

    frameId = requestAnimationFrame(tick)
    return {
      stop: () => {
        active = false
        cancelAnimationFrame(frameId)
        return frames
      },
    }
  }, targetColors)
}

test("이미지 이동 후 IndexedDB 저장이 지연되는 동안에도 이전 위치로 되돌아가지 않고 최종 좌표를 유지한다", async ({ openContext }) => {
  const { page } = await openResizeProject(openContext)
  const start = await fittedObject(page)
  await waitForSelection(page, true)
  const stageBox = await canvasBox(page)

  const commitHold = await holdReadWriteCommits(page)
  const startCenterX = (start.left + start.right) / 2
  const startCenterY = (start.top + start.bottom) / 2
  const moveDx = 84
  const moveDy = 52

  let samples: FrameBoundsSample[] = []
  let finalPreview = start
  try {
    await page.mouse.move(startCenterX, startCenterY)
    await page.mouse.down()
    await page.mouse.move(startCenterX + moveDx, startCenterY + moveDy, { steps: 10 })
    finalPreview = await renderedBounds(page)
    assert.ok(finalPreview.left > (start.left + 60))
    assert.ok(finalPreview.top > (start.top + 35))

    const monitor = await startCanvasBoundsMonitor(page, color)
    try {
      await page.mouse.up()
      await expect.poll(() => commitHold.evaluate((ctrl) => ctrl.readHeldCount())).toBeGreaterThan(0)
      await paintedFrame(page, 6)
      await commitHold.evaluate((ctrl) => ctrl.release())
      await paintedFrame(page, 6)
    } finally {
      samples = await monitor.evaluate((ctrl) => ctrl.stop())
      await monitor.dispose()
    }
  } finally {
    await commitHold.evaluate((ctrl) => ctrl.restore())
    await commitHold.dispose()
  }

  assert.ok(samples.length > 0)
  for (const sample of samples) {
    assert.equal(sample.found, true)
    const sampleLeft = stageBox.x + (sample.leftRatio * stageBox.width)
    const sampleRight = stageBox.x + (sample.rightRatio * stageBox.width)
    const sampleTop = stageBox.y + (sample.topRatio * stageBox.height)
    const sampleBottom = stageBox.y + (sample.bottomRatio * stageBox.height)
    assert.ok(Math.abs(sampleLeft - finalPreview.left) <= 3)
    assert.ok(Math.abs(sampleRight - finalPreview.right) <= 3)
    assert.ok(Math.abs(sampleTop - finalPreview.top) <= 3)
    assert.ok(Math.abs(sampleBottom - finalPreview.bottom) <= 3)
  }

  const afterSave = await renderedBounds(page)
  assert.ok(Math.abs(afterSave.left - finalPreview.left) <= 2)
  assert.ok(Math.abs(afterSave.top - finalPreview.top) <= 2)
})

test("두 이미지를 그룹 생성하고 해제하는 전환 프레임 동안 이미지 픽셀이 공백 없이 연속 표시된다", async ({ openContext }) => {
  const firstColor: RgbColor = [220, 48, 56]
  const secondColor: RgbColor = [36, 98, 224]
  const { page } = await openNewEditor(openContext)
  await uploadImagesViaChooser(page, [
    { name: "first.png", color: firstColor, width: 160, height: 120 },
    { name: "second.png", color: secondColor, width: 160, height: 120 },
  ])

  await findCanvasColorBounds(page, firstColor, { tolerance: 0 })
  await findCanvasColorBounds(page, secondColor, { tolerance: 0 })
  await fitCanvasView(page)
  await paintedFrame(page)

  const firstBounds = await findCanvasColorBounds(page, firstColor, { tolerance: 0 })
  const secondBounds = await findCanvasColorBounds(page, secondColor, { tolerance: 0 })
  const startX = Math.min(firstBounds.x, secondBounds.x) - 24
  const startY = Math.min(firstBounds.y, secondBounds.y) - 36
  const endX = Math.max(firstBounds.x + firstBounds.width, secondBounds.x + secondBounds.width) + 24
  const endY = Math.max(firstBounds.y + firstBounds.height, secondBounds.y + secondBounds.height) + 24

  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(endX, endY, { steps: 6 })
  await page.mouse.up()

  const createGroupButton = page.getByRole("button", { name: "그룹 만들기", exact: true })
  await createGroupButton.waitFor({ state: "visible" })
  const groupTray = page.getByRole("toolbar", { name: "그룹 도구", exact: true })

  let groupFrames: boolean[] = []
  const groupMonitor = await startCanvasPresenceMonitor(page, [firstColor, secondColor])
  try {
    await createGroupButton.click()
    await groupTray.waitFor({ state: "visible" })
    await paintedFrame(page, 6)
  } finally {
    groupFrames = await groupMonitor.evaluate((ctrl) => ctrl.stop())
    await groupMonitor.dispose()
  }

  assert.ok(groupFrames.length > 0)
  assert.equal(groupFrames.every(Boolean), true)

  let ungroupFrames: boolean[] = []
  const ungroupMonitor = await startCanvasPresenceMonitor(page, [firstColor, secondColor])
  try {
    await groupTray.getByRole("button", { name: "그룹 해제", exact: true }).click()
    await groupTray.waitFor({ state: "hidden" })
    await paintedFrame(page, 6)
  } finally {
    ungroupFrames = await ungroupMonitor.evaluate((ctrl) => ctrl.stop())
    await ungroupMonitor.dispose()
  }

  assert.ok(ungroupFrames.length > 0)
  assert.equal(ungroupFrames.every(Boolean), true)
  assert.equal(await hasCanvasColor(page, firstColor, { tolerance: 0 }), true)
  assert.equal(await hasCanvasColor(page, secondColor, { tolerance: 0 }), true)
})

test("메모 Color Picker를 드래그하는 동안 저장 완료 전에도 캔버스 렌더링 색상이 실시간으로 변경된다", async ({ openContext }) => {
  const { page } = await openNewEditor(openContext)
  await page.getByRole("button", { name: "메모 추가", exact: true }).click()
  await fittedObject(page, memoColor)

  const memoBounds = await findCanvasColorBounds(page, memoColor, { tolerance: 0 })
  const samplePoint = {
    x: memoBounds.x + (memoBounds.width * 0.75),
    y: memoBounds.y + (memoBounds.height * 0.75),
  }
  const initialPixel = await readCanvasPixelAt(page, samplePoint)
  assert.deepEqual(initialPixel.slice(0, 3), [255, 255, 255])

  const writeTracker = await page.evaluateHandle(() => {
    const originalPut = IDBObjectStore.prototype.put
    let memoWrites = 0
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "memos") memoWrites += 1
      return originalPut.call(this, value, key)
    }
    return {
      readMemoWrites: () => memoWrites,
      restore: () => {
        IDBObjectStore.prototype.put = originalPut
      },
    }
  })

  try {
    const memoTray = page.getByRole("toolbar", { name: "메모 도구", exact: true })
    await memoTray.waitFor({ state: "visible" })
    await memoTray.getByRole("button", { name: "메모 배경색", exact: true }).click()

    const dialog = page.getByRole("dialog", { name: "메모 배경색", exact: true })
    await dialog.waitFor({ state: "visible" })
    const colorArea = dialog.getByRole("group", { name: /채도와 명도/ })
    const hexInput = dialog.getByRole("textbox", { name: "HEX", exact: true })
    const areaBox = await colorArea.boundingBox()
    assert.ok(areaBox)

    const firstTarget = {
      x: areaBox.x + (areaBox.width * 0.8),
      y: areaBox.y + (areaBox.height * 0.25),
    }
    const secondTarget = {
      x: areaBox.x + (areaBox.width * 0.85),
      y: areaBox.y + (areaBox.height * 0.75),
    }

    await page.mouse.move(firstTarget.x, firstTarget.y)
    await page.mouse.down()
    await page.mouse.move(firstTarget.x + 6, firstTarget.y + 6, { steps: 4 })
    await paintedFrame(page)

    const firstHex = await hexInput.inputValue()
    assert.notEqual(firstHex.toUpperCase(), "#FFFFFF")
    const firstRgb = parseHexRgb(firstHex)
    const firstPixel = await readCanvasPixelAt(page, samplePoint)
    assert.ok(Math.abs(firstPixel[0] - firstRgb[0]) <= 6)
    assert.ok(Math.abs(firstPixel[1] - firstRgb[1]) <= 6)
    assert.ok(Math.abs(firstPixel[2] - firstRgb[2]) <= 6)
    assert.equal(await writeTracker.evaluate((ctrl) => ctrl.readMemoWrites()), 0)

    await page.mouse.move(secondTarget.x, secondTarget.y, { steps: 6 })
    await paintedFrame(page)

    const secondHex = await hexInput.inputValue()
    assert.notEqual(secondHex.toUpperCase(), firstHex.toUpperCase())
    const secondRgb = parseHexRgb(secondHex)
    const secondPixel = await readCanvasPixelAt(page, samplePoint)
    assert.ok(Math.abs(secondPixel[0] - secondRgb[0]) <= 6)
    assert.ok(Math.abs(secondPixel[1] - secondRgb[1]) <= 6)
    assert.ok(Math.abs(secondPixel[2] - secondRgb[2]) <= 6)
    assert.equal(await writeTracker.evaluate((ctrl) => ctrl.readMemoWrites()), 0)

    await page.mouse.up()
    await expect.poll(() => writeTracker.evaluate((ctrl) => ctrl.readMemoWrites())).toBeGreaterThan(0)
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden" })

    await paintedFrame(page)
    const committedPixel = await readCanvasPixelAt(page, samplePoint)
    assert.ok(Math.abs(committedPixel[0] - secondRgb[0]) <= 6)
    assert.ok(Math.abs(committedPixel[1] - secondRgb[1]) <= 6)
    assert.ok(Math.abs(committedPixel[2] - secondRgb[2]) <= 6)
  } finally {
    await writeTracker.evaluate((ctrl) => ctrl.restore())
    await writeTracker.dispose()
  }
})

type RenderedRect = {
  left: number
  right: number
  top: number
  bottom: number
}

function unionRenderedBounds(first: RenderedRect, second: RenderedRect): RenderedRect {
  return {
    left: Math.min(first.left, second.left),
    right: Math.max(first.right, second.right),
    top: Math.min(first.top, second.top),
    bottom: Math.max(first.bottom, second.bottom),
  }
}

test("데스크톱에서 긴 라벨 뱃지가 돌출된 그룹의 변과 꼭짓점을 드래그하면 소속 이미지 비율을 유지하며 조절점이 포인터를 추종한다", async ({ openContext }) => {
  const firstColor: RgbColor = [214, 52, 64]
  const secondColor: RgbColor = [34, 112, 218]
  const firstOriginal = { width: 200, height: 120 }
  const secondOriginal = { width: 120, height: 160 }
  const longLabel = "긴 이미지 라벨 텍스트가 프레임 너비를 넘어서 오른쪽으로 돌출되는 테스트 라벨"

  const { page } = await openNewEditor(openContext)
  await uploadImagesViaChooser(page, [
    { name: "group-first.png", color: firstColor, width: firstOriginal.width, height: firstOriginal.height },
    { name: "group-second.png", color: secondColor, width: secondOriginal.width, height: secondOriginal.height },
  ])

  await findCanvasColorBounds(page, firstColor, { tolerance: 0 })
  await findCanvasColorBounds(page, secondColor, { tolerance: 0 })
  await fitCanvasView(page)
  await paintedFrame(page)

  const secondInitial = await findCanvasColorBounds(page, secondColor, { tolerance: 0 })
  const secondCenter = rectCenter(secondInitial)
  await page.mouse.dblclick(secondCenter.x, secondCenter.y)
  const inspector = page.getByRole("complementary", { name: "이미지 상세", exact: true })
  await inspector.waitFor({ state: "visible" })

  const labelInput = inspector.getByRole("textbox", { name: "이미지 라벨", exact: true })
  await labelInput.fill(longLabel)
  await labelInput.press("Enter")
  await waitForInputValue(labelInput, longLabel)

  const keepRatio = inspector.getByRole("checkbox", { name: "비율 유지", exact: true })
  assert.equal(await keepRatio.isChecked(), true)
  await keepRatio.click()
  assert.equal(await keepRatio.isChecked(), false)

  await inspector.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await inspector.waitFor({ state: "hidden" })

  await fitCanvasView(page)
  await paintedFrame(page)
  assert.equal(await page.getByLabel("확대율", { exact: true }).textContent(), "100%")

  const firstBeforeMarquee = await findCanvasColorBounds(page, firstColor, { tolerance: 0 })
  const secondBeforeMarquee = await findCanvasColorBounds(page, secondColor, { tolerance: 0 })
  const marqueeStartX = Math.min(firstBeforeMarquee.x, secondBeforeMarquee.x) - 32
  const marqueeStartY = Math.min(firstBeforeMarquee.y, secondBeforeMarquee.y) - 56
  const firstMarqueeRight = firstBeforeMarquee.x + firstBeforeMarquee.width
  const secondMarqueeRight = secondBeforeMarquee.x + secondBeforeMarquee.width
  const firstMarqueeBottom = firstBeforeMarquee.y + firstBeforeMarquee.height
  const secondMarqueeBottom = secondBeforeMarquee.y + secondBeforeMarquee.height
  const marqueeEndX = Math.max(firstMarqueeRight, secondMarqueeRight) + 24
  const marqueeEndY = Math.max(firstMarqueeBottom, secondMarqueeBottom) + 24

  await page.mouse.move(marqueeStartX, marqueeStartY)
  await page.mouse.down()
  await page.mouse.move(marqueeEndX, marqueeEndY, { steps: 6 })
  await page.mouse.up()

  const createGroupButton = page.getByRole("button", { name: "그룹 만들기", exact: true })
  await createGroupButton.waitFor({ state: "visible" })
  await createGroupButton.click()
  const groupTray = page.getByRole("toolbar", { name: "그룹 도구", exact: true })
  await groupTray.waitFor({ state: "visible" })
  await groupTray.getByRole("button", { name: "수평 배치", exact: true }).click()
  await fitCanvasView(page)
  await paintedFrame(page)

  const firstBeforeEdge = await renderedBounds(page, firstColor)
  const secondBeforeEdge = await renderedBounds(page, secondColor)
  const unionBeforeEdge = unionRenderedBounds(firstBeforeEdge, secondBeforeEdge)
  const edgeStartX = unionBeforeEdge.right + 1
  const edgeStartY = (unionBeforeEdge.top + unionBeforeEdge.bottom) / 2
  const edgeDeltaX = 80
  const edgeDeltaY = 18

  await page.mouse.move(edgeStartX, edgeStartY)
  await page.mouse.down()
  await page.mouse.move(edgeStartX + edgeDeltaX, edgeStartY + edgeDeltaY, { steps: 10 })
  await page.mouse.up()
  await paintedFrame(page)

  const firstAfterEdge = await renderedBounds(page, firstColor)
  const secondAfterEdge = await renderedBounds(page, secondColor)
  const unionAfterEdge = unionRenderedBounds(firstAfterEdge, secondAfterEdge)
  const edgeRightDelta = unionAfterEdge.right - unionBeforeEdge.right
  const edgeCenterYAfter = (unionAfterEdge.top + unionAfterEdge.bottom) / 2

  assert.ok(Math.abs(edgeRightDelta - edgeDeltaX) <= 4)
  assert.ok(Math.abs(unionAfterEdge.left - unionBeforeEdge.left) <= 3)
  assert.ok(Math.abs(edgeCenterYAfter - edgeStartY) <= 3)
  assert.ok((firstAfterEdge.right - firstAfterEdge.left) > ((firstBeforeEdge.right - firstBeforeEdge.left) + 20))
  assert.ok((firstAfterEdge.bottom - firstAfterEdge.top) > ((firstBeforeEdge.bottom - firstBeforeEdge.top) + 15))
  assert.ok((secondAfterEdge.right - secondAfterEdge.left) > ((secondBeforeEdge.right - secondBeforeEdge.left) + 15))
  assert.ok((secondAfterEdge.bottom - secondAfterEdge.top) > ((secondBeforeEdge.bottom - secondBeforeEdge.top) + 20))

  const afterEdgeManifest = await savedGeometry(page)
  assert.equal(afterEdgeManifest.groups?.length, 1)
  assert.equal(afterEdgeManifest.placements.length, 2)
  const firstEdgeSaved = afterEdgeManifest.placements.find(({ registrationOrder }) => registrationOrder === 1)
  const secondEdgeSaved = afterEdgeManifest.placements.find(({ registrationOrder }) => registrationOrder === 2)
  assert.ok(firstEdgeSaved)
  assert.ok(secondEdgeSaved)
  assert.ok(firstEdgeSaved.groupId !== undefined)
  assert.equal(firstEdgeSaved.groupId, secondEdgeSaved.groupId)
  assert.equal(secondEdgeSaved.keepRatio, false)

  const firstOriginalRatio = firstOriginal.width / firstOriginal.height
  const secondOriginalRatio = secondOriginal.width / secondOriginal.height
  const firstEdgeScale = firstEdgeSaved.width / firstOriginal.width
  const secondEdgeScale = secondEdgeSaved.width / secondOriginal.width
  assert.ok(firstEdgeScale > 1.15)
  assert.ok(Math.abs(firstEdgeScale - secondEdgeScale) <= 0.02)
  assert.ok(Math.abs((firstEdgeSaved.width / firstEdgeSaved.height) - firstOriginalRatio) <= 0.02)
  assert.ok(Math.abs((secondEdgeSaved.width / secondEdgeSaved.height) - secondOriginalRatio) <= 0.02)

  const unionWidthAfterEdge = unionAfterEdge.right - unionAfterEdge.left
  const unionHeightAfterEdge = unionAfterEdge.bottom - unionAfterEdge.top
  const cornerStartX = unionAfterEdge.right + 1
  const cornerStartY = unionAfterEdge.bottom + 1
  const cornerDeltaX = 64
  const cornerDeltaY = Math.round((cornerDeltaX * unionHeightAfterEdge) / unionWidthAfterEdge)

  await page.mouse.move(cornerStartX, cornerStartY)
  await page.mouse.down()
  await page.mouse.move(cornerStartX + cornerDeltaX, cornerStartY + cornerDeltaY, { steps: 10 })
  await page.mouse.up()
  await paintedFrame(page)

  const firstAfterCorner = await renderedBounds(page, firstColor)
  const secondAfterCorner = await renderedBounds(page, secondColor)
  const unionAfterCorner = unionRenderedBounds(firstAfterCorner, secondAfterCorner)
  const cornerRightDelta = unionAfterCorner.right - unionAfterEdge.right
  const cornerBottomDelta = unionAfterCorner.bottom - unionAfterEdge.bottom

  assert.ok(Math.abs(unionAfterCorner.left - unionAfterEdge.left) <= 3)
  assert.ok(Math.abs(unionAfterCorner.top - unionAfterEdge.top) <= 3)
  assert.ok(Math.abs(cornerRightDelta - cornerDeltaX) <= 4)
  assert.ok(Math.abs(cornerBottomDelta - cornerDeltaY) <= 4)

  const afterCornerManifest = await savedGeometry(page)
  assert.equal(afterCornerManifest.groups?.length, 1)
  assert.equal(afterCornerManifest.placements.length, 2)
  const firstCornerSaved = afterCornerManifest.placements.find(({ registrationOrder }) => registrationOrder === 1)
  const secondCornerSaved = afterCornerManifest.placements.find(({ registrationOrder }) => registrationOrder === 2)
  assert.ok(firstCornerSaved)
  assert.ok(secondCornerSaved)
  assert.equal(secondCornerSaved.keepRatio, false)
  assert.ok(firstCornerSaved.width > firstEdgeSaved.width)
  assert.ok(secondCornerSaved.width > secondEdgeSaved.width)

  const firstCornerScale = firstCornerSaved.width / firstOriginal.width
  const secondCornerScale = secondCornerSaved.width / secondOriginal.width
  assert.ok(Math.abs(firstCornerScale - secondCornerScale) <= 0.02)
  assert.ok(Math.abs((firstCornerSaved.width / firstCornerSaved.height) - firstOriginalRatio) <= 0.02)
  assert.ok(Math.abs((secondCornerSaved.width / secondCornerSaved.height) - secondOriginalRatio) <= 0.02)

  const firstRenderedRatio = (firstAfterCorner.right - firstAfterCorner.left) / (firstAfterCorner.bottom - firstAfterCorner.top)
  const secondRenderedRatio = (secondAfterCorner.right - secondAfterCorner.left) / (secondAfterCorner.bottom - secondAfterCorner.top)
  assert.ok(Math.abs(firstRenderedRatio - (firstCornerSaved.width / firstCornerSaved.height)) <= 0.04)
  assert.ok(Math.abs(secondRenderedRatio - (secondCornerSaved.width / secondCornerSaved.height)) <= 0.04)
})

test("모바일에서 터치 다중 선택으로 그룹을 만들고 조절점을 터치 드래그하면 소속 이미지가 균일 비율로 조절되고 ZIP에 저장된다", async ({ openContext }) => {
  const firstColor: RgbColor = [214, 52, 64]
  const secondColor: RgbColor = [34, 112, 218]
  const firstOriginal = { width: 120, height: 90 }
  const secondOriginal = { width: 90, height: 120 }

  const { context, page } = await openNewEditor(openContext, { mobile: true })
  await uploadImagesViaChooser(
    page,
    [
      { name: "mobile-group-first.png", color: firstColor, width: firstOriginal.width, height: firstOriginal.height },
      { name: "mobile-group-second.png", color: secondColor, width: secondOriginal.width, height: secondOriginal.height },
    ],
    { touch: true },
  )

  await findCanvasColorBounds(page, firstColor, { tolerance: 0 })
  await findCanvasColorBounds(page, secondColor, { tolerance: 0 })
  const clearSelection = page.getByRole("button", { name: "선택 해제", exact: true })
  if (await clearSelection.isVisible()) {
    await clearSelection.tap()
  }
  await fitCanvasView(page, true)
  await paintedFrame(page)

  const firstBox = await findCanvasColorBounds(page, firstColor, { tolerance: 0 })
  const secondBox = await findCanvasColorBounds(page, secondColor, { tolerance: 0 })
  await waitForSelection(page, false)

  const firstTouchPoint = { x: firstBox.x + 12, y: firstBox.y + 12 }
  const secondCenter = rectCenter(secondBox)
  const exitMultiSelect = page.getByRole("button", { name: "다중 선택 종료", exact: true })

  const longPressSession = await context.newCDPSession(page)
  try {
    await longPressSession.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ id: 1, x: Math.round(firstTouchPoint.x), y: Math.round(firstTouchPoint.y) }],
    })
    await exitMultiSelect.waitFor({ state: "visible" })
    await longPressSession.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    })
  } finally {
    await longPressSession.detach()
  }

  await page.touchscreen.tap(secondCenter.x, secondCenter.y)
  const createGroupButton = page.getByRole("button", { name: "그룹 만들기", exact: true })
  await createGroupButton.waitFor({ state: "visible" })
  await createGroupButton.tap()

  const ungroupButton = page.getByRole("button", { name: "그룹 해제", exact: true })
  await ungroupButton.waitFor({ state: "visible" })
  const horizontalArrange = page.getByRole("button", { name: "수평 배치", exact: true })
  await horizontalArrange.waitFor({ state: "visible" })
  await horizontalArrange.tap()
  await paintedFrame(page)

  await clearSelection.tap()
  await fitCanvasView(page, true)
  await paintedFrame(page)
  const arrangedFirst = await findCanvasColorBounds(page, firstColor, { tolerance: 0 })
  const arrangedCenter = rectCenter(arrangedFirst)
  await page.touchscreen.tap(arrangedCenter.x, arrangedCenter.y)
  await ungroupButton.waitFor({ state: "visible" })
  await paintedFrame(page)

  const firstBefore = await renderedBounds(page, firstColor)
  const secondBefore = await renderedBounds(page, secondColor)
  const unionBefore = unionRenderedBounds(firstBefore, secondBefore)
  const touchStartX = unionBefore.right + 14
  const touchStartY = Math.round((unionBefore.top + unionBefore.bottom) / 2)
  const touchDragDeltaX = 36
  const dragSteps = 8

  const dragSession = await context.newCDPSession(page)
  try {
    await dragSession.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ id: 1, x: touchStartX, y: touchStartY }],
    })
    for (let step = 1; step <= dragSteps; step += 1) {
      const nextX = touchStartX + ((touchDragDeltaX * step) / dragSteps)
      await dragSession.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ id: 1, x: nextX, y: touchStartY }],
      })
      await paintedFrame(page, 1)
    }
    await dragSession.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    })
  } finally {
    await dragSession.detach()
  }
  await paintedFrame(page)

  const firstAfter = await renderedBounds(page, firstColor)
  const secondAfter = await renderedBounds(page, secondColor)
  const unionAfter = unionRenderedBounds(firstAfter, secondAfter)
  const centerYBefore = (unionBefore.top + unionBefore.bottom) / 2
  const centerYAfter = (unionAfter.top + unionAfter.bottom) / 2

  assert.ok(unionAfter.right > (unionBefore.right + 20))
  assert.ok(Math.abs(unionAfter.left - unionBefore.left) <= 3)
  assert.ok(Math.abs(centerYAfter - centerYBefore) <= 3)
  assert.ok((firstAfter.right - firstAfter.left) > ((firstBefore.right - firstBefore.left) + 8))
  assert.ok((firstAfter.bottom - firstAfter.top) > ((firstBefore.bottom - firstBefore.top) + 6))
  assert.ok((secondAfter.right - secondAfter.left) > ((secondBefore.right - secondBefore.left) + 6))
  assert.ok((secondAfter.bottom - secondAfter.top) > ((secondBefore.bottom - secondBefore.top) + 8))

  const manifest = await savedGeometry(page)
  assert.equal(manifest.groups?.length, 1)
  assert.equal(manifest.placements.length, 2)
  const firstSaved = manifest.placements.find(({ registrationOrder }) => registrationOrder === 1)
  const secondSaved = manifest.placements.find(({ registrationOrder }) => registrationOrder === 2)
  assert.ok(firstSaved)
  assert.ok(secondSaved)
  assert.ok(firstSaved.groupId !== undefined)
  assert.equal(firstSaved.groupId, secondSaved.groupId)

  const firstOriginalRatio = firstOriginal.width / firstOriginal.height
  const secondOriginalRatio = secondOriginal.width / secondOriginal.height
  const firstScale = firstSaved.width / firstOriginal.width
  const secondScale = secondSaved.width / secondOriginal.width
  assert.ok(firstScale > 1.08)
  assert.ok(Math.abs(firstScale - secondScale) <= 0.03)
  assert.ok(Math.abs((firstSaved.width / firstSaved.height) - firstOriginalRatio) <= 0.02)
  assert.ok(Math.abs((secondSaved.width / secondSaved.height) - secondOriginalRatio) <= 0.02)

  const firstRenderedRatio = (firstAfter.right - firstAfter.left) / (firstAfter.bottom - firstAfter.top)
  const secondRenderedRatio = (secondAfter.right - secondAfter.left) / (secondAfter.bottom - secondAfter.top)
  assert.ok(Math.abs(firstRenderedRatio - (firstSaved.width / firstSaved.height)) <= 0.05)
  assert.ok(Math.abs(secondRenderedRatio - (secondSaved.width / secondSaved.height)) <= 0.05)
})
