import assert from "node:assert/strict"
import type { Page } from "@playwright/test"
import { expect, test, type OpenContext } from "../../support/playwright/fixtures.ts"
import { findCanvasColorBounds, hasCanvasColor, rectCenter } from "../../support/playwright/canvas-probe.ts"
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
  await fitCanvasView(page)
  return renderedBounds(page, targetColor)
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
