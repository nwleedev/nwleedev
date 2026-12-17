import assert from "node:assert/strict"
import type { Locator, Page } from "@playwright/test"
import { expect, test, type OpenContext } from "../../support/playwright/fixtures.ts"
import { findCanvasColorBounds, rectCenter } from "../../support/playwright/canvas-probe.ts"
import { fillHexColor, fitCanvasView, openNewEditor, waitForInputValue } from "../../support/playwright/controls.ts"
import { readDownloadBytes } from "../../support/playwright/downloads.ts"
import type { RgbColor } from "../../support/playwright/image-assets.ts"
import { paintedFrame } from "../../support/playwright/timing.ts"

async function openEditor(openContext: OpenContext, transparent = false) {
  const { page } = await openNewEditor(openContext)
  await upload(page, 220, transparent)
  return page
}

async function upload(page: Page, red = 220, transparent = false, green = 30, blue = 40) {
  const data = await page.evaluate(({ redChannel, greenChannel, blueChannel, transparent }) => {
    const canvas = document.createElement("canvas")
    canvas.width = 160
    canvas.height = 100
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    context.fillStyle = `rgb(${redChannel}, ${greenChannel}, ${blueChannel})`
    context.fillRect(0, 0, 80, 100)
    if (!transparent) {
      context.fillStyle = "rgb(35, 70, 220)"
      context.fillRect(80, 0, 80, 100)
    }
    return canvas.toDataURL("image/png").split(",")[1]
  }, { redChannel: red, greenChannel: green, blueChannel: blue, transparent })
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "이미지 추가", exact: true }).click()
  await (await chooser).setFiles({ name: "reference.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") })
  await findCanvasColorBounds(page, [red, green, blue], { tolerance: 0 })
}

async function findColorBounds(page: Page, target: RgbColor) {
  await paintedFrame(page)
  const bounds = await findCanvasColorBounds(page, target, { tolerance: 0, minAlpha: 1 })
  const right = bounds.x + bounds.width - 1
  const bottom = bounds.y + bounds.height - 1
  return {
    left: bounds.x,
    right,
    top: bounds.y,
    bottom,
    x: (bounds.x + right) / 2,
    y: (bounds.y + bottom) / 2,
  }
}

async function fitPhoto(page: Page, target: RgbColor = [220, 30, 40]) {
  await fitCanvasView(page)
  return findColorBounds(page, target)
}

async function openPhotoDetail(page: Page) {
  const photo = await fitPhoto(page)
  await page.mouse.dblclick(photo.x, photo.y)
  const panel = page.getByRole("complementary", { name: "이미지 상세", exact: true })
  await panel.waitFor({ state: "visible" })
  return panel
}

async function setColorHex(page: Page, trigger: Locator, dialogName: string, hex: string) {
  await trigger.click()
  const dialog = page.getByRole("dialog", { name: dialogName, exact: true })
  await dialog.waitFor({ state: "visible" })
  await fillHexColor(dialog.getByRole("textbox", { name: "HEX", exact: true }), hex)
  await page.keyboard.press("Escape")
  await dialog.waitFor({ state: "hidden" })
}

async function readSvgExport(page: Page, panel: Locator) {
  const started = page.waitForEvent("download")
  await panel.getByRole("button", { name: "이미지 저장", exact: true }).click()
  const download = await started
  assert.match(download.suggestedFilename(), /\.nwlee\.svg$/)
  const source = (await readDownloadBytes(download)).toString()

  return page.evaluate(async (markup) => {
    const svg = new DOMParser().parseFromString(markup, "image/svg+xml")
    const parseError = svg.querySelector("parsererror")?.textContent ?? undefined
    const images = await Promise.all(Array.from(svg.querySelectorAll("image"), async (element) => {
      const href = element.getAttribute("href")
      if (!href) throw new Error("SVG image is unavailable")
      const image = new Image()
      image.src = href
      await image.decode()
      const canvas = document.createElement("canvas")
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Canvas context is unavailable")
      context.drawImage(image, 0, 0)
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
      const containsBlue = data.some((value, i) => (
        (i % 4 === 0) && value === 35 && data[i + 1] === 70 && data[i + 2] === 220 && data[i + 3] > 0
      ))
      const containsYellow = data.some((value, i) => (
        (i % 4 === 0) && value === 235 && data[i + 1] === 200 && data[i + 2] === 30 && data[i + 3] > 0
      ))
      return { width: canvas.width, height: canvas.height, containsBlue, containsYellow }
    }))
    const texts = Array.from(svg.querySelectorAll("text"), (node) => node.textContent ?? "")
    const strokes = Array.from(svg.querySelectorAll("rect[stroke]"), (node) => node.getAttribute("stroke") ?? "")
    return { parseError, images, texts, text: texts.join(" "), strokes, markup }
  }, source)
}

test("내보내기 패널은 캔버스를 유지하고 너비, 범위 적용과 초점 복귀를 제공한다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  const canvas = page.getByRole("region", { name: "캔버스", exact: true })
  const before = await canvas.boundingBox()
  assert.ok(before)
  const trigger = page.getByRole("button", { name: "이미지 내보내기", exact: true })
  const uploadControl = await page.getByRole("button", { name: "이미지 추가", exact: true }).boundingBox()
  const archiveControl = await page.getByRole("button", { name: "편집용 ZIP 저장", exact: true }).boundingBox()
  assert.ok(uploadControl && archiveControl)
  await trigger.click()

  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await panel.waitFor({ state: "visible" })
  const divider = panel.getByRole("separator", { name: "내보내기 패널 너비" })
  await divider.hover()
  const archiveCovered = await panel.evaluate((dialog, point) => {
    const front = document.elementFromPoint(point.x, point.y)
    return front !== null && dialog.contains(front)
  }, rectCenter(archiveControl))
  assert.equal(archiveCovered, true)
  assert.equal((await canvas.boundingBox())?.width, before.width)
  const initialPanel = await panel.boundingBox()
  const dividerBox = await divider.boundingBox()
  assert.ok(initialPanel && dividerBox)
  assert.equal(initialPanel.width, 400)
  assert.equal(initialPanel.y, 0)
  const background = rectCenter(uploadControl)
  let backgroundUploadOpened = false
  page.once("filechooser", () => { backgroundUploadOpened = true })
  await page.mouse.click(background.x, background.y)
  assert.equal(await panel.isVisible(), true)
  assert.equal(backgroundUploadOpened, false)
  const position = rectCenter(dividerBox)
  const resizeInput = await page.context().newCDPSession(page)
  try {
    await resizeInput.send("Input.dispatchMouseEvent", {
      type: "mousePressed", button: "left", buttons: 1, clickCount: 1, ...position,
    })
    await resizeInput.send("Input.dispatchMouseEvent", {
      type: "mouseMoved", button: "left", buttons: 1, x: position.x - 45, y: position.y,
    })
    await resizeInput.send("Input.dispatchMouseEvent", {
      type: "mouseReleased", button: "left", clickCount: 1, x: position.x - 80, y: position.y,
    })
  } finally {
    await resizeInput.detach()
  }
  const draggedPanel = await panel.boundingBox()
  assert.ok(draggedPanel)
  assert.equal(draggedPanel.width, initialPanel.width + 80)
  assert.equal((await canvas.boundingBox())?.width, before.width)

  await divider.focus()
  await divider.press("ArrowLeft")
  const widenedPanel = await panel.boundingBox()
  assert.ok(widenedPanel && widenedPanel.width > draggedPanel.width)
  await divider.press("ArrowRight")
  const narrowedPanel = await panel.boundingBox()
  assert.ok(narrowedPanel && narrowedPanel.width < widenedPanel.width)

  const outputSizePattern = /^(\d+) × (\d+) px$/
  const outputSize = panel.getByText(outputSizePattern)
  const originalSize = await outputSize.textContent()
  assert.ok(originalSize)
  const originalDimensions = originalSize.match(outputSizePattern)
  assert.ok(originalDimensions)
  await panel.getByRole("button", { name: "출력 범위 조절" }).click()
  const editor = page.getByRole("dialog", { name: "출력 범위 조절" })
  await editor.waitFor({ state: "visible" })
  const viewport = page.viewportSize()
  const popover = await editor.boundingBox()
  assert.ok(viewport && popover)
  assert.equal(popover.width, viewport.width / 2)
  assert.equal(popover.height, viewport.height / 2)
  assert.equal(popover.x, (viewport.width - popover.width) / 2)
  assert.equal(popover.y, (viewport.height - popover.height) / 2)
  const rangePreview = editor.getByRole("region", { name: "내보내기 미리보기 이동" })
  const applyButton = editor.getByRole("button", { name: "적용", exact: true })
  const resetRange = editor.getByRole("button", { name: "범위 재설정", exact: true })
  const [previewBox, applyBox] = await Promise.all([rangePreview.boundingBox(), applyButton.boundingBox()])
  assert.ok(previewBox && applyBox)
  assert.ok(Math.abs((previewBox.x + previewBox.width) - (applyBox.x + applyBox.width)) <= 1)
  assert.equal(await resetRange.count(), 1)
  assert.equal(await resetRange.isVisible(), true)
  const resetBox = await resetRange.boundingBox()
  assert.ok(resetBox)
  assert.ok(resetBox.x >= previewBox.x && resetBox.x + resetBox.width <= previewBox.x + previewBox.width)
  assert.ok(resetBox.y >= previewBox.y && resetBox.y + resetBox.height <= previewBox.y + previewBox.height / 2)
  const handle = editor.getByRole("button", { name: "내보내기 범위 오른쪽 아래 조절" })
  const originalHandle = await handle.boundingBox()
  assert.ok(originalHandle)
  const handleCenter = rectCenter(originalHandle)
  await page.mouse.move(handleCenter.x, handleCenter.y)
  await page.mouse.down()
  await page.mouse.move(handleCenter.x - 40, handleCenter.y - 30)
  await page.mouse.up()
  assert.deepEqual(await resetRange.boundingBox(), resetBox)
  assert.deepEqual(await applyButton.boundingBox(), applyBox)
  const changedHandle = await handle.boundingBox()
  await page.mouse.move(rectCenter(previewBox).x, rectCenter(previewBox).y)
  await page.mouse.wheel(0, -120)
  const zoom = editor.getByLabel("현재 미리보기 배율", { exact: true })
  await zoom.filter({ hasNotText: /^100%$/ }).waitFor()
  await page.mouse.wheel(0, 120)
  await zoom.getByText("100%", { exact: true }).waitFor()
  assert.deepEqual(await handle.boundingBox(), changedHandle)
  assert.equal(await resetRange.isVisible(), true)
  await editor.getByRole("button", { name: "취소", exact: true }).click()
  await editor.waitFor({ state: "hidden" })
  assert.equal(await outputSize.textContent(), originalSize)
  const previewTrigger = panel.getByRole("button", { name: "출력 범위 조절", exact: true })
  const focusedPreviewTrigger = previewTrigger.and(page.locator(":focus"))
  await focusedPreviewTrigger.waitFor()

  await previewTrigger.click()
  await editor.waitFor({ state: "visible" })
  const reopenedHandle = await handle.boundingBox()
  assert.ok(reopenedHandle)
  const reopenedCenter = rectCenter(reopenedHandle)
  await page.mouse.move(reopenedCenter.x, reopenedCenter.y)
  await page.mouse.down()
  await page.mouse.move(reopenedCenter.x - 40, reopenedCenter.y - 30)
  await page.mouse.up()
  await editor.getByRole("button", { name: "적용", exact: true }).click()
  await editor.waitFor({ state: "hidden" })
  await outputSize.filter({ hasNotText: new RegExp(`^${originalSize}$`) }).waitFor()
  const appliedDimensions = (await outputSize.textContent())?.match(outputSizePattern)
  assert.ok(appliedDimensions)
  assert.ok(Number(appliedDimensions[1]) < Number(originalDimensions[1]))
  assert.ok(Number(appliedDimensions[2]) < Number(originalDimensions[2]))
  await focusedPreviewTrigger.waitFor()

  await previewTrigger.click()
  await editor.waitFor({ state: "visible" })
  const appliedHandle = await handle.boundingBox()
  assert.ok(appliedHandle && appliedHandle.x < originalHandle.x)
  await editor.getByRole("button", { name: "취소", exact: true }).click()
  await editor.waitFor({ state: "hidden" })
  await panel.getByRole("slider", { name: "미리보기 배율" }).press("ArrowRight")
  const panelZoom = panel.getByRole("status", { name: "현재 미리보기 배율" })
  assert.equal(await panelZoom.textContent(), "105%")
  const movingPreview = panel.getByRole("region", { name: "내보내기 미리보기 이동" })
  await movingPreview.hover()
  const zoomedPreview = await movingPreview.boundingBox()
  assert.ok(zoomedPreview)
  const previewCenter = rectCenter(zoomedPreview)
  await page.mouse.move(previewCenter.x, previewCenter.y)
  await page.mouse.down()
  await page.mouse.move(previewCenter.x - 30, previewCenter.y - 20, { steps: 3 })
  await page.mouse.up()
  assert.equal(await editor.isVisible(), false)
  await previewTrigger.click()
  await editor.waitFor({ state: "visible" })
  await page.keyboard.press("Escape")
  await editor.waitFor({ state: "hidden" })
  await focusedPreviewTrigger.waitFor()
  await panel.getByRole("button", { name: "출력 범위 초기화" }).click()
  assert.equal(await outputSize.textContent(), originalSize)
  assert.equal(await panelZoom.textContent(), "105%")

  await previewTrigger.click()
  await editor.waitFor({ state: "visible" })
  const upperLeft = editor.getByRole("button", { name: "내보내기 범위 왼쪽 위 조절" })
  const lowerLeft = editor.getByRole("button", { name: "내보내기 범위 왼쪽 아래 조절" })
  const [upperBox, lowerBox] = await Promise.all([upperLeft.boundingBox(), lowerLeft.boundingBox()])
  assert.ok(upperBox && lowerBox)
  const upper = rectCenter(upperBox)
  const lower = rectCenter(lowerBox)
  const leftEdge = { x: upper.x, y: upper.y + (lower.y - upper.y) / 4 }
  const viewportBefore = await rangePreview.evaluate((element) => ({ x: element.scrollLeft, y: element.scrollTop }))
  await page.mouse.move(leftEdge.x, leftEdge.y)
  await page.mouse.down()
  await page.mouse.move(leftEdge.x + 30, leftEdge.y + 4)
  await page.mouse.up()
  const viewportAfter = await rangePreview.evaluate((element) => ({ x: element.scrollLeft, y: element.scrollTop }))
  assert.deepEqual(viewportAfter, viewportBefore)
  const movedUpper = await upperLeft.boundingBox()
  assert.ok(movedUpper && movedUpper.x > upperBox.x)
  assert.equal(movedUpper.y, upperBox.y)
  await applyButton.click()
  await editor.waitFor({ state: "hidden" })
  await outputSize.filter({ hasNotText: new RegExp(`^${originalSize}$`) }).waitFor()
  const edgeDimensions = (await outputSize.textContent())?.match(outputSizePattern)
  assert.ok(edgeDimensions)
  assert.ok(Number(edgeDimensions[1]) < Number(originalDimensions[1]))
  assert.equal(edgeDimensions[2], originalDimensions[2])
  await focusedPreviewTrigger.waitFor()

  await previewTrigger.click()
  await editor.waitFor()
  const croppedHandle = await upperLeft.boundingBox()
  const croppedApply = await applyButton.boundingBox()
  const croppedPopover = await editor.boundingBox()
  const croppedSize = await outputSize.textContent()
  assert.ok(croppedHandle)
  await editor.getByRole("slider", { name: "미리보기 배율" }).press("ArrowRight")
  const rangeZoom = editor.getByRole("status", { name: "현재 미리보기 배율" })
  assert.equal(await rangeZoom.textContent(), "105%")
  const previewImage = rangePreview.getByRole("img", { name: "내보내기 미리보기", exact: true })
  const imageBeforePan = await previewImage.boundingBox()
  await rangePreview.press("ArrowRight")
  const pannedImage = await previewImage.boundingBox()
  assert.ok(imageBeforePan && pannedImage && pannedImage.x !== imageBeforePan.x)
  const croppedHandleAtPan = await upperLeft.boundingBox()
  assert.ok(croppedHandleAtPan)
  await resetRange.press("Enter")
  await resetRange.and(page.locator(":focus")).waitFor()
  const restoredHandle = await upperLeft.boundingBox()
  assert.ok(restoredHandle && restoredHandle.x < croppedHandleAtPan.x)
  assert.deepEqual(await editor.boundingBox(), croppedPopover)
  assert.deepEqual(await applyButton.boundingBox(), croppedApply)
  assert.deepEqual(await resetRange.boundingBox(), resetBox)
  assert.equal(await resetRange.count(), 1)
  assert.equal(await rangeZoom.textContent(), "105%")
  assert.deepEqual(await previewImage.boundingBox(), pannedImage)
  assert.equal(await outputSize.textContent(), croppedSize)
  await applyButton.click()
  await editor.waitFor({ state: "hidden" })
  assert.equal(await outputSize.textContent(), originalSize)
  assert.equal(await panelZoom.textContent(), "105%")
  await focusedPreviewTrigger.waitFor()

  await panel.getByRole("button", { name: "이미지 내보내기 닫기" }).click()
  await panel.waitFor({ state: "hidden" })
  await trigger.and(page.locator(":focus")).waitFor()

  await trigger.press("Enter")
  await panel.waitFor()
  const close = panel.getByRole("button", { name: "이미지 내보내기 닫기", exact: true })
  await close.and(page.locator(":focus")).waitFor()
  await page.keyboard.press("Shift+Tab")
  await divider.and(page.locator(":focus")).waitFor()
  await page.keyboard.press("Tab")
  await close.and(page.locator(":focus")).waitFor()
  await page.keyboard.press("Escape")
  await panel.waitFor({ state: "hidden" })
  await trigger.and(page.locator(":focus")).waitFor()
})

async function narrowExportRange(page: Page, panel: Locator) {
  await panel.getByRole("button", { name: "출력 범위 조절" }).click()
  const range = page.getByRole("dialog", { name: "출력 범위 조절" })
  await range.getByRole("button", { name: "내보내기 범위 오른쪽 조절" }).press("Shift+ArrowLeft")
  await range.getByRole("button", { name: "적용", exact: true }).click()
  await range.waitFor({ state: "hidden" })
}

test("짧은 창에서 페이지와 글자를 확대해도 범위 팝업의 제목과 적용 버튼에 접근한다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  await page.setViewportSize({ width: 780, height: 360 })
  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const trigger = panel.getByRole("button", { name: "출력 범위 조절", exact: true })
  await trigger.click()

  const session = await page.context().newCDPSession(page)
  try {
    await session.send("Emulation.setPageScaleFactor", { pageScaleFactor: 3 })
    await page.waitForFunction(() => window.visualViewport?.scale === 3)
    await page.locator("html").evaluate((element) => { element.style.fontSize = "200%" })

    const range = page.getByRole("dialog", { name: "출력 범위 조절", exact: true })
    const title = range.getByRole("heading", { name: "출력 범위 조절", exact: true })
    const preview = range.getByRole("region", { name: "내보내기 미리보기 이동", exact: true })
    const corner = range.getByRole("button", { name: "내보내기 범위 오른쪽 아래 조절", exact: true })
    const reset = range.getByRole("button", { name: "범위 재설정", exact: true })
    const apply = range.getByRole("button", { name: "적용", exact: true })
    const applyPosition = async () => {
      const box = await apply.boundingBox()
      const scrollTop = await range.evaluate((element) => element.scrollTop)
      assert.ok(box)
      return box.y + scrollTop
    }
    await range.waitFor()
    assert.equal(await reset.count(), 1)
    assert.equal(await reset.isVisible(), true)
    const originalPreview = await preview.boundingBox()
    const originalDialog = await range.boundingBox()
    const originalApply = await applyPosition()
    assert.ok(originalPreview && originalDialog)
    const resetPosition = await reset.boundingBox()
    assert.ok(resetPosition)
    assert.ok(resetPosition.x >= originalPreview.x)
    assert.ok(resetPosition.x + resetPosition.width <= originalPreview.x + originalPreview.width)
    assert.ok(resetPosition.y >= originalPreview.y)
    assert.ok(resetPosition.y + resetPosition.height <= originalPreview.y + originalPreview.height / 2)

    const offsetInPreview = async () => {
      const [button, area] = await Promise.all([reset.boundingBox(), preview.boundingBox()])
      assert.ok(button && area)
      return { x: button.x - area.x, y: button.y - area.y, width: button.width, height: button.height }
    }
    const initialOffset = await offsetInPreview()
    await corner.press("ArrowLeft")
    assert.deepEqual(await offsetInPreview(), initialOffset)
    assert.equal(await title.evaluate((element) => element.scrollWidth <= element.clientWidth), true)
    assert.equal(await range.evaluate((element) => element.scrollWidth <= element.clientWidth), true)
    assert.equal((await preview.boundingBox())?.height, originalPreview.height)
    assert.deepEqual(await range.boundingBox(), originalDialog)
    assert.equal(await applyPosition(), originalApply)

    await reset.press("Enter")
    await reset.and(page.locator(":focus")).waitFor()
    assert.deepEqual(await offsetInPreview(), initialOffset)
    await apply.focus()
    const button = await apply.boundingBox()
    assert.ok(button && button.y >= originalDialog.y)
    assert.ok(button.y + button.height <= originalDialog.y + originalDialog.height)
    await apply.press("Enter")
    await range.waitFor({ state: "hidden" })
    await trigger.and(page.locator(":focus")).waitFor()
  } finally {
    await session.detach()
  }
})

test("캔버스 확대, 선택 해제와 독립 메모 추가 및 편집은 내보내기 범위와 배율을 유지하고 이미지를 추가하면 초기화한다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  const trigger = page.getByRole("button", { name: "이미지 내보내기", exact: true })
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const outputSize = panel.getByText(/^\d+ × \d+ px$/)
  const previewZoom = panel.getByRole("status", { name: "현재 미리보기 배율" })
  const resetRange = panel.getByRole("button", { name: "출력 범위 초기화", exact: true })
  const close = panel.getByRole("button", { name: "이미지 내보내기 닫기", exact: true })
  await trigger.click()
  const originalSize = await outputSize.textContent()
  assert.ok(originalSize)
  await narrowExportRange(page, panel)
  const appliedSize = await outputSize.textContent()
  assert.ok(appliedSize)
  assert.notEqual(appliedSize, originalSize)
  await panel.getByRole("slider", { name: "미리보기 배율" }).press("ArrowRight")
  assert.equal(await previewZoom.textContent(), "105%")
  await close.click()
  await panel.waitFor({ state: "hidden" })

  const canvasZoom = page.getByLabel("확대율", { exact: true })
  const originalCanvasZoom = await canvasZoom.textContent()
  await page.getByRole("button", { name: "확대", exact: true }).click()
  assert.notEqual(await canvasZoom.textContent(), originalCanvasZoom)
  const canvas = page.getByRole("region", { name: "캔버스", exact: true })
  await canvas.click()

  await trigger.click()
  assert.equal(await outputSize.textContent(), appliedSize)
  assert.equal(await previewZoom.textContent(), "105%")
  await resetRange.waitFor()
  await close.click()
  await panel.waitFor({ state: "hidden" })

  await page.getByRole("button", { name: "메모 추가", exact: true }).click()
  const memoTray = page.getByRole("toolbar", { name: "메모 도구", exact: true })
  await memoTray.getByRole("button", { name: "상세", exact: true }).click()
  const memoDetail = page.getByRole("complementary", { name: "메모 상세", exact: true })
  await memoDetail.waitFor({ state: "visible" })
  await memoDetail.getByRole("textbox", { name: "메모", exact: true }).fill("내보내기에서 제외될 메모")
  await memoDetail.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await memoDetail.waitFor({ state: "hidden" })

  await trigger.click()
  assert.equal(await outputSize.textContent(), appliedSize)
  assert.equal(await previewZoom.textContent(), "105%")
  await resetRange.waitFor()
  await close.click()
  await panel.waitFor({ state: "hidden" })

  await fitCanvasView(page)
  await upload(page, 120)
  await trigger.click()
  await panel.getByRole("img", { name: "내보내기 미리보기" }).waitFor()
  assert.notEqual(await outputSize.textContent(), originalSize)
  assert.equal(await previewZoom.textContent(), "100%")
  assert.equal(await resetRange.count(), 0)
})

test("불투명도와 테두리 색상을 각각 바꾸면 내보내기 범위와 미리보기 배율이 초기화된다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  const trigger = page.getByRole("button", { name: "이미지 내보내기", exact: true })
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const outputSize = panel.getByText(/^\d+ × \d+ px$/)
  const previewZoom = panel.getByRole("status", { name: "현재 미리보기 배율" })
  const close = panel.getByRole("button", { name: "이미지 내보내기 닫기", exact: true })
  const edits = [
    async (inspector: Locator) => {
      const opacity = inspector.getByRole("spinbutton", { name: "불투명도 (%)", exact: true })
      await opacity.fill("40")
      await opacity.press("Enter")
    },
    async (inspector: Locator) => {
      await setColorHex(page, inspector.getByRole("button", { name: "테두리 색상", exact: true }), "테두리 색상", "#2A6BCD")
    },
  ]

  await trigger.click()
  const defaultSize = await outputSize.textContent()
  assert.ok(defaultSize)

  for (const edit of edits) {
    await narrowExportRange(page, panel)
    await panel.getByRole("slider", { name: "미리보기 배율", exact: true }).press("ArrowRight")
    assert.notEqual(await outputSize.textContent(), defaultSize)
    assert.equal(await previewZoom.textContent(), "105%")
    await close.click()
    await panel.waitFor({ state: "hidden" })

    await edit(await openPhotoDetail(page))
    await trigger.click()
    await panel.getByRole("img", { name: "내보내기 미리보기", exact: true }).waitFor()
    assert.equal(await outputSize.textContent(), defaultSize)
    assert.equal(await previewZoom.textContent(), "100%")
  }
})

async function cropRightHalf(page: Page, inspector: Locator) {
  const tray = page.getByRole("toolbar", { name: "이미지 도구", exact: true })
  await tray.getByRole("button", { name: "자르기", exact: true }).click()
  const width = inspector.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const height = Number(await inspector.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true }).inputValue())
  const croppedWidth = Number(await width.inputValue()) / 2
  await width.fill(String(croppedWidth))
  await width.press("Enter")
  await inspector.getByRole("button", { name: "원본 크기로 되돌리기", exact: true }).and(page.locator(":enabled")).waitFor()
  return { width: croppedWidth, height }
}

test("SVG에 내장된 이미지에서도 캔버스에서 잘라낸 픽셀이 제거되고 테두리와 라벨 배지를 유지한다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  const inspector = await openPhotoDetail(page)
  const frame = await cropRightHalf(page, inspector)

  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await panel.getByText("SVG", { exact: true }).click()
  const exported = await readSvgExport(page, panel)
  assert.equal(exported.parseError, undefined)
  assert.deepEqual(exported.images, [{ ...frame, containsBlue: false, containsYellow: false }])
  assert.ok(exported.texts.includes("1"))
  assert.ok(exported.strokes.some((stroke) => stroke.toLowerCase() === "#000000"))
})

test("이미지별 JPG 품질 미리보기와 저장 결과에서 잘라낸 영역을 제외한다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  const inspector = await openPhotoDetail(page)
  const label = "선택한 이미지의 JPG 품질 미리보기"
  const preview = inspector.getByRole("img", { name: label, exact: true })
  const sampleRight = () => preview.evaluate(async (image) => {
    if (!(image instanceof HTMLImageElement)) throw new Error("Image preview is unavailable")
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas context is unavailable")
    context.drawImage(image, 0, 0)
    const pixel = context.getImageData(Math.floor(canvas.width * 0.75), Math.floor(canvas.height / 2), 1, 1)
    return { source: image.src, color: Array.from(pixel.data) }
  })
  const original = await sampleRight()
  assert.ok(original.color[2] > original.color[0])

  const frame = await cropRightHalf(page, inspector)
  await expect
    .poll(() =>
      preview.evaluate((img, target) => {
        if (!(img instanceof HTMLImageElement)) return false
        if (!img.complete) return false
        return (img.src !== target.source) && (img.naturalWidth === target.width)
      }, { source: original.source, width: frame.width }),
    )
    .toBe(true)
  const cropped = await sampleRight()
  assert.ok(cropped.color[0] > cropped.color[2], JSON.stringify(cropped.color))

  const quality = inspector.getByRole("spinbutton", { name: /JPG 품질/ })
  await quality.fill("0")
  await quality.press("Enter")
  await waitForInputValue(quality, "0")
  await expect
    .poll(() =>
      preview.evaluate((img, source) => {
        if (!(img instanceof HTMLImageElement)) return false
        return img.complete && (img.src !== source)
      }, cropped.source),
    )
    .toBe(true)
  const compressed = await sampleRight()
  assert.ok(compressed.color[0] > compressed.color[2], JSON.stringify(compressed.color))
  assert.notDeepEqual(compressed.color, cropped.color)

  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await panel.getByText("JPG", { exact: true }).click()
  assert.equal(await panel.getByRole("slider", { name: "전체 JPG 품질" }).inputValue(), "100")
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    panel.getByRole("button", { name: "이미지 저장", exact: true }).click(),
  ])
  assert.match(download.suggestedFilename(), /\.nwlee\.jpg$/)
  const downloadedBytes = await readDownloadBytes(download)
  const result = await page.evaluate(async ({ bytes, frame }) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }))
    try {
      const canvas = new OffscreenCanvas(image.width, image.height)
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Canvas context is unavailable")
      context.drawImage(image, 0, 0)
      const x = 32 + Math.floor(frame.width * 0.75)
      const y = image.height - 32 - Math.floor(frame.height / 2)
      return { width: image.width, color: Array.from(context.getImageData(x, y, 1, 1).data) }
    } finally {
      image.close()
    }
  }, { bytes: Array.from(downloadedBytes), frame })
  assert.equal(result.width, frame.width + 64)
  assert.deepEqual(result.color, compressed.color)
})

test("이미지별 JPG 품질 저장에 실패하면 마지막 저장값으로 돌아가고 다시 조절할 수 있다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  const inspector = await openPhotoDetail(page)
  const quality = inspector.getByRole("spinbutton", { name: /JPG 품질/ })
  const originalQuality = await quality.inputValue()
  const trigger = page.getByRole("button", { name: "이미지 내보내기", exact: true })
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })

  async function downloadJpg() {
    await trigger.click()
    await panel.getByText("JPG", { exact: true }).click()
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      panel.getByRole("button", { name: "이미지 저장", exact: true }).click(),
    ])
    const bytes = await readDownloadBytes(download)
    await panel.getByRole("button", { name: "이미지 내보내기 닫기", exact: true }).click()
    await panel.waitFor({ state: "hidden" })
    await trigger.and(page.locator(":focus")).waitFor()
    return bytes
  }

  const original = await downloadJpg()
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (record: unknown, key?: IDBValidKey) {
      const request = put.call(this, record, key)
      if (this.name === "placements" && record && typeof record === "object" && "quality" in record && record.quality === 0) {
        IDBObjectStore.prototype.put = put
        request.addEventListener("success", () => this.transaction.abort(), { once: true })
      }
      return request
    }
  })
  await quality.fill("0")
  await quality.press("Enter")
  await inspector.getByRole("alert").filter({ hasText: "이미지 품질을 저장하지 못했습니다." }).waitFor()
  await waitForInputValue(quality, originalQuality)
  assert.deepEqual(await downloadJpg(), original)

  await quality.fill("1")
  await quality.press("Enter")
  await waitForInputValue(quality, "1")
  await quality.fill("0")
  await quality.press("Enter")
  await waitForInputValue(quality, "0")
  const next = await downloadJpg()
  assert.notDeepEqual(next, original)
  assert.equal(await quality.inputValue(), "0")
})

test("SVG는 XML 특수문자 라벨을 유효하게 내보내고 독립 메모를 제외하며 사용자 지정 범위 밖 배지와 영역을 자른다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  const inspector = await openPhotoDetail(page)
  const specialLabel = "A<&>\"'라벨"
  const labelInput = inspector.getByRole("textbox", { name: "이미지 라벨", exact: true })
  await labelInput.fill(specialLabel)
  await labelInput.press("Enter")
  await inspector.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await inspector.waitFor({ state: "hidden" })

  await page.getByRole("button", { name: "메모 추가", exact: true }).click()
  const memoTray = page.getByRole("toolbar", { name: "메모 도구", exact: true })
  await memoTray.getByRole("button", { name: "상세", exact: true }).click()
  const memoDetail = page.getByRole("complementary", { name: "메모 상세", exact: true })
  await memoDetail.waitFor({ state: "visible" })
  await memoDetail.getByRole("textbox", { name: "메모", exact: true }).fill("EXCLUDED_MEMO_LINE\n".repeat(12))
  await memoDetail.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await memoDetail.waitFor({ state: "hidden" })

  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await panel.getByText("SVG", { exact: true }).click()
  assert.equal(await panel.getByRole("alert").filter({ hasText: "메모가 일부 잘립니다." }).count(), 0)
  const full = await readSvgExport(page, panel)
  assert.equal(full.parseError, undefined)
  assert.deepEqual(full.images, [{ width: 160, height: 100, containsBlue: true, containsYellow: false }])
  assert.ok(full.texts.includes(specialLabel))
  assert.equal(full.text.includes("EXCLUDED_MEMO_LINE"), false)

  await panel.getByRole("button", { name: "출력 범위 조절" }).click()
  const range = page.getByRole("dialog", { name: "출력 범위 조절" })
  const topLeft = range.getByRole("button", { name: "내보내기 범위 왼쪽 위 조절" })
  for (let i = 0; i < 6; i++) await topLeft.press("Shift+ArrowDown")
  const rightEdge = range.getByRole("button", { name: "내보내기 범위 오른쪽 조절" })
  for (let i = 0; i < 12; i++) await rightEdge.press("Shift+ArrowLeft")
  await range.getByRole("button", { name: "적용", exact: true }).click()
  await range.waitFor({ state: "hidden" })

  const clipped = await readSvgExport(page, panel)
  assert.equal(clipped.parseError, undefined)
  assert.equal(clipped.text.includes(specialLabel), false)
  assert.equal(clipped.images.length, 1)
  assert.equal(clipped.images[0].containsBlue, false)
  assert.ok(clipped.images[0].width < 160)
})

test("JPG 품질을 바꾼 뒤 PNG와 SVG에서는 100으로 고정하고 JPG 값은 복원한다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await panel.waitFor({ state: "visible" })
  const formats = panel.getByRole("radiogroup", { name: "파일 형식" })
  await formats.getByText("JPG", { exact: true }).click()
  const quality = panel.getByRole("slider", { name: "전체 JPG 품질" })
  await quality.focus()
  await quality.press("Home")
  assert.equal(await quality.inputValue(), "0")
  await quality.press("End")
  assert.equal(await quality.inputValue(), "100")
  await quality.press("Home")
  for (let step = 0; step < 37; step++) await quality.press("ArrowRight")
  assert.equal(await quality.inputValue(), "37")

  for (const format of ["PNG", "SVG"]) {
    await formats.getByText(format, { exact: true }).click()
    assert.equal(await quality.inputValue(), "100")
    assert.equal(await quality.isDisabled(), true)
  }

  await formats.getByText("JPG", { exact: true }).click()
  assert.equal(await quality.inputValue(), "37")
  assert.equal(await quality.isDisabled(), false)
})

type CompositeSample = {
  width: number
  height: number
  image: number[]
  transparent: number[]
  border: number[]
  margin: number[]
}

async function sampleComposite(page: Page, source: { url: string } | { bytes: number[]; mimeType: string }): Promise<CompositeSample> {
  return page.evaluate(async (input) => {
    const url = "url" in input ? input.url : URL.createObjectURL(new Blob([new Uint8Array(input.bytes)], { type: input.mimeType }))
    const image = new Image()
    image.src = url
    try {
      await image.decode()
      const canvas = document.createElement("canvas")
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Canvas 2D is unavailable")
      context.drawImage(image, 0, 0)
      const pixel = (x: number, y: number) => Array.from(context.getImageData(x, y, 1, 1).data)
      const imageTop = canvas.height - 32 - 100
      return {
        width: canvas.width,
        height: canvas.height,
        image: pixel(72, imageTop + 50),
        transparent: pixel(152, imageTop + 50),
        border: pixel(35, imageTop + 50),
        margin: pixel(8, 8),
      }
    } finally {
      if (!("url" in input)) URL.revokeObjectURL(url)
    }
  }, source)
}

function assertColor(actual: number[], expected: readonly number[], tolerance = 2) {
  assert.equal(actual.length, expected.length)
  for (let index = 0; index < expected.length; index++) {
    assert.ok(Math.abs(actual[index] - expected[index]) <= tolerance,
      `channel ${index}: expected ${expected[index]}, received ${actual[index]}`)
  }
}

async function downloadComposite(page: Page, panel: Locator) {
  const started = page.waitForEvent("download")
  await panel.getByRole("button", { name: "이미지 저장", exact: true }).click()
  const download = await started
  return { name: download.suggestedFilename(), bytes: await readDownloadBytes(download) }
}

test("데스크톱에서 미리보기 생성 중과 완료 후에 파일명과 해상도를 표시한다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  const title = await page.getByRole("heading", { level: 1 }).textContent()
  const decodeGate = await page.evaluateHandle(() => {
    const decode = HTMLImageElement.prototype.decode
    let release: () => void = () => {}
    let blocked = new Promise<void>((resolve) => { release = resolve })
    const gate = { pending: false, advance() {
      release()
      gate.pending = false
      blocked = new Promise<void>((resolve) => { release = resolve })
    } }
    HTMLImageElement.prototype.decode = async function () {
      if (this.src.startsWith("blob:")) {
        gate.pending = true
        await blocked
      }
      return decode.call(this)
    }
    return gate
  })
  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const formats = panel.getByRole("radiogroup", { name: "파일 형식" })
  const size = panel.getByText(/^\d+ × \d+ px$/)
  const save = panel.getByRole("button", { name: "이미지 저장", exact: true })
  const retiredMetadata = panel.getByText(/^(?:계산 중|예상 용량.*|[\d,]+\s*B|\/)$/).filter({ visible: true })
  const initialSize = await size.textContent()
  for (const format of ["PNG", "SVG", "JPG"]) {
    await formats.getByText(format, { exact: true }).click()
    await page.waitForFunction((gate) => gate.pending, decodeGate)
    const filename = panel.getByRole("group", { name: `${title}.nwlee.${format.toLowerCase()}`, exact: true })
    assert.equal(await filename.isVisible(), true)
    assert.equal(await size.textContent(), initialSize)
    assert.equal(await retiredMetadata.count(), 0, `${format} 미리보기 생성 중 파일 정보`)

    await decodeGate.evaluate((gate) => gate.advance())
    await save.and(page.locator(":enabled")).waitFor()
    assert.equal(await filename.isVisible(), true)
    assert.equal(await size.textContent(), initialSize)
    assert.equal(await retiredMetadata.count(), 0, `${format} 미리보기 완료 후 파일 정보`)
  }

  const info = panel.getByRole("button", { name: "한도 상세", exact: true })
  await info.click()
  const limits = page.getByRole("dialog", { name: "한도 상세", exact: true })
  for (const limit of [/각 12,288 px$/, /28,000,000$/, /^(?:최대 )?64 MiB$/]) {
    await limits.getByText(limit).waitFor()
  }
  await limits.getByRole("button", { name: "내보내기 설정으로 돌아가기" }).click()
  await limits.waitFor({ state: "hidden" })
  await info.and(page.locator(":focus")).waitFor()
  assert.equal(await formats.getByRole("radio", { name: "JPG" }).isChecked(), true)
  assert.equal(await size.textContent(), initialSize)
})

test("데스크톱 전체와 선택 내보내기의 미리보기 및 PNG SVG JPG 파일에 이미지 알파와 불투명 내부 테두리를 반영하고 메모는 제외한다", async ({ openContext }) => {
  const page = await openEditor(openContext, true)
  const inspector = await openPhotoDetail(page)
  const opacity = inspector.getByRole("spinbutton", { name: "불투명도 (%)", exact: true })
  await opacity.fill("40")
  await opacity.press("Enter")
  const borderWidth = inspector.getByRole("spinbutton", { name: "테두리 굵기", exact: true })
  await borderWidth.fill("8")
  await borderWidth.press("Enter")
  await setColorHex(page, inspector.getByRole("button", { name: "테두리 색상", exact: true }), "테두리 색상", "#2A6BCD")
  await inspector.getByRole("button", { name: "상세 닫기", exact: true }).click()

  await page.getByRole("button", { name: "메모 추가", exact: true }).click()
  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const preview = panel.getByRole("img", { name: "내보내기 미리보기", exact: true })
  await preview.waitFor({ state: "visible" })
  const formats = panel.getByRole("radiogroup", { name: "파일 형식" })

  const dimensions = panel.getByText(/^\d+ × \d+ px$/)
  const width = async () => Number((await dimensions.textContent())?.split(" × ")[0])
  const mimeTypes = { PNG: "image/png", SVG: "image/svg+xml", JPG: "image/jpeg" }
  for (const selected of [false, true]) {
    if (selected) {
      const fullWidth = await width()
      await panel.getByRole("button", { name: "출력 범위 조절" }).click()
      const range = page.getByRole("dialog", { name: "출력 범위 조절" })
      const rightEdge = range.getByRole("button", { name: "내보내기 범위 오른쪽 조절" })
      for (let i = 0; i < 4; i++) await rightEdge.press("Shift+ArrowLeft")
      await range.getByRole("button", { name: "적용", exact: true }).click()
      await range.waitFor({ state: "hidden" })
      const selectedWidth = await width()
      assert.ok(selectedWidth < fullWidth - 32)
    }
    const expectedWidth = await width()
    for (const format of ["PNG", "SVG", "JPG"] as const) {
      await formats.getByText(format, { exact: true }).click()
      const mimeType = mimeTypes[format]
      const saved = await downloadComposite(page, panel)
      const previewSource = await preview.evaluate(async (element) => {
        if (!(element instanceof HTMLImageElement)) throw new Error("Export preview is unavailable")
        await element.decode()
        const response = await fetch(element.currentSrc)
        return { url: element.currentSrc, type: response.headers.get("Content-Type") }
      })
      assert.equal(previewSource.type, mimeType)
      const shown = await sampleComposite(page, { url: previewSource.url })
      const extension = format.toLowerCase()
      assert.match(saved.name, new RegExp(`\\.nwlee\\.${extension}$`))
      const file = await sampleComposite(page, { bytes: Array.from(saved.bytes), mimeType })
      assert.equal(shown.width, expectedWidth)
      assert.deepEqual({ width: shown.width, height: shown.height }, { width: file.width, height: file.height })
      assert.equal(await dimensions.textContent(), `${file.width} × ${file.height} px`)
      if (format === "PNG") {
        assert.equal(saved.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
        assert.equal(saved.bytes.readUInt32BE(16), file.width)
        assert.equal(saved.bytes.readUInt32BE(20), file.height)
      }
      for (const sample of [shown, file]) {
        assertColor(sample.border, [42, 107, 205, 255], format === "JPG" ? 8 : 2)
        if (format === "JPG") {
          assertColor(sample.image, [241, 165, 169, 255], 8)
          assertColor(sample.transparent, [255, 255, 255, 255], 4)
          assertColor(sample.margin, [255, 255, 255, 255], 4)
        } else {
          assertColor(sample.image, [220, 30, 40, 102])
          assertColor(sample.transparent, [0, 0, 0, 0])
          assertColor(sample.margin, [0, 0, 0, 0])
        }
      }
      if (format === "JPG" && !selected) {
        const quality = panel.getByRole("slider", { name: "전체 JPG 품질" })
        await quality.press("Home")
        const compressed = await downloadComposite(page, panel)
        assert.equal(compressed.name, saved.name)
        assert.equal(compressed.bytes.readUInt16BE(0), 0xffd8)
        assert.ok(compressed.bytes.length < saved.bytes.length)
        const smaller = await sampleComposite(page, { bytes: Array.from(compressed.bytes), mimeType })
        assert.equal(smaller.width, file.width)
        assert.equal(smaller.height, file.height)
        await quality.press("End")
        await panel.getByRole("button", { name: "이미지 저장" }).and(page.locator(":enabled")).waitFor()
      }
    }
  }
})

test("그룹 바깥 테두리, 배지와 통합 z-순서를 PNG와 SVG 내보내기에 반영한다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  await upload(page, 30, false, 180, 60)
  const first = await fitPhoto(page, [220, 30, 40])
  const second = await findColorBounds(page, [30, 180, 60])

  const startX = Math.min(first.left, second.left) - 24
  const startY = Math.min(first.top, second.top) - 36
  const endX = Math.max(first.right, second.right) + 24
  const endY = Math.max(first.bottom, second.bottom) + 24
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(endX, endY, { steps: 6 })
  await page.mouse.up()

  await page.getByRole("button", { name: "그룹 만들기", exact: true }).click()
  const groupTray = page.getByRole("toolbar", { name: "그룹 도구", exact: true })
  await groupTray.waitFor({ state: "visible" })
  await groupTray.getByRole("button", { name: "수평 배치", exact: true }).click()
  await groupTray.getByRole("button", { name: "상세", exact: true }).click()

  const groupDetail = page.getByRole("complementary", { name: "그룹 상세", exact: true })
  await groupDetail.waitFor({ state: "visible" })
  const groupLabel = "비교<그룹>"
  const groupLabelInput = groupDetail.getByRole("textbox", { name: "그룹 라벨", exact: true })
  await groupLabelInput.fill(groupLabel)
  await groupLabelInput.press("Enter")
  const groupBorderWidth = groupDetail.getByRole("spinbutton", { name: "테두리 굵기", exact: true })
  await groupBorderWidth.fill("6")
  await groupBorderWidth.press("Enter")
  await setColorHex(page, groupDetail.getByRole("button", { name: "테두리 색상", exact: true }), "테두리 색상", "#2563EB")
  await groupDetail.getByRole("button", { name: "상세 닫기", exact: true }).click()

  await upload(page, 235, false, 200, 30)

  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const formats = panel.getByRole("radiogroup", { name: "파일 형식" })
  await formats.getByText("SVG", { exact: true }).click()
  const svg = await readSvgExport(page, panel)
  assert.equal(svg.parseError, undefined)
  assert.ok(svg.texts.includes(groupLabel))
  assert.ok(svg.strokes.some((stroke) => stroke.toLowerCase() === "#2563eb"))
  assert.equal(svg.images.length, 3)
  assert.equal(svg.images.at(-1)?.containsYellow, true)

  await formats.getByText("PNG", { exact: true }).click()
  const png = await downloadComposite(page, panel)
  assert.equal(png.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  const hasGroupBorderColor = await page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" }))
    try {
      const canvas = new OffscreenCanvas(image.width, image.height)
      const context = canvas.getContext("2d")
      if (!context) throw new Error("Canvas 2D is unavailable")
      context.drawImage(image, 0, 0)
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
      for (let i = 0; i < data.length; i += 4) {
        if (Math.abs(data[i] - 37) <= 2 && Math.abs(data[i + 1] - 99) <= 2 && Math.abs(data[i + 2] - 235) <= 2 && data[i + 3] === 255) {
          return true
        }
      }
      return false
    } finally {
      image.close()
    }
  }, Array.from(png.bytes))
  assert.equal(hasGroupBorderColor, true)
})

async function holdProjectRead(page: Page) {
  return page.evaluateHandle(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const transaction = database.transaction("projects", "readwrite")
    const store = transaction.objectStore("projects")
    let locked = true
    function keepActive() {
      if (locked) {
        store.count().onsuccess = keepActive
      }
    }
    transaction.addEventListener("complete", () => database.close(), { once: true })
    await new Promise<void>((resolve) => {
      store.count().onsuccess = () => {
        resolve()
        keepActive()
      }
    })

    const originalGet = IDBObjectStore.prototype.get
    let readCount = 0
    let released = false
    IDBObjectStore.prototype.get = function (key: IDBValidKey | IDBKeyRange) {
      if (this.name === "projects") {
        readCount += 1
      }
      return originalGet.call(this, key)
    }

    return {
      readCount: () => readCount,
      release: () => {
        if (released) return
        released = true
        locked = false
        IDBObjectStore.prototype.get = originalGet
      },
    }
  })
}

test("내보내기 진입 준비가 지연되는 동안 트리거에 진행 상태를 표시하고 중복 클릭을 차단한다", async ({ openContext }) => {
  const page = await openEditor(openContext)
  const trigger = page.getByRole("button", { name: "이미지 내보내기", exact: true })
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await trigger.and(page.locator(":enabled")).waitFor()

  const readLock = await holdProjectRead(page)
  try {
    await trigger.click()
    await expect(trigger).toHaveAttribute("aria-busy", "true")
    assert.equal(await panel.count(), 0)

    const triggerBox = await trigger.boundingBox()
    assert.ok(triggerBox)
    const center = rectCenter(triggerBox)
    await page.mouse.click(center.x, center.y)
    await paintedFrame(page, 2)

    await expect(trigger).toHaveAttribute("aria-busy", "true")
    assert.equal(await readLock.evaluate((state) => state.readCount()), 1)

    await readLock.evaluate((state) => state.release())
    await panel.waitFor({ state: "visible" })
    await expect(trigger).not.toHaveAttribute("aria-busy", "true")
    await paintedFrame(page, 2)

    assert.equal(await panel.count(), 1)
    assert.equal(await panel.isVisible(), true)
    assert.equal(await readLock.evaluate((state) => state.readCount()), 1)
  } finally {
    await readLock.evaluate((state) => state.release())
    await readLock.dispose()
  }
})
