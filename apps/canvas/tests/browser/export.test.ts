import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { chromium, type Page } from "playwright"

const origin = "http://127.0.0.1:5173"
const temporaryRoot = new URL("../../../../temps/", import.meta.url)

async function openEditor(t: TestContext) {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-export-", temporaryRoot)))
  const context = await chromium.launchPersistentContext(profile, {
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  })
  t.after(async () => {
    await context.close()
    await rm(profile, { recursive: true, force: true })
  })

  const page = context.pages()[0]
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
  await page.waitForURL("**/projects/*")
  await upload(page)
  return page
}

async function upload(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 160
    canvas.height = 100
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    context.fillStyle = "rgb(220, 30, 40)"
    context.fillRect(0, 0, 80, 100)
    context.fillStyle = "rgb(35, 70, 220)"
    context.fillRect(80, 0, 80, 100)
    return canvas.toDataURL("image/png").split(",")[1]
  })
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "이미지 추가", exact: true }).click()
  await (await chooser).setFiles({ name: "reference.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") })
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[role="region"][aria-label="캔버스"] canvas')
    if (!(canvas instanceof HTMLCanvasElement)) return false
    const context = canvas.getContext("2d")
    if (!context) return false
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] === 220 && data[index + 1] === 30 && data[index + 2] === 40) return true
    }
    return false
  })
}

function center(box: { x: number; y: number; width: number; height: number }) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function waitForFocus(page: Page, name: string) {
  await page.waitForFunction((label) => document.activeElement?.getAttribute("aria-label") === label, name)
}

test("내보내기 패널은 캔버스를 유지하고 너비, 범위 적용과 초점 복귀를 제공한다", async (t) => {
  const page = await openEditor(t)
  const canvas = page.locator('[role="region"][aria-label="캔버스"]')
  const before = await canvas.boundingBox()
  assert.ok(before)
  const trigger = page.getByRole("button", { name: "이미지 내보내기", exact: true })
  await trigger.click()

  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await panel.waitFor({ state: "visible" })
  assert.equal((await canvas.boundingBox())?.width, before.width)
  const divider = panel.getByRole("separator", { name: "내보내기 패널 너비" })
  await divider.hover()
  const initialPanel = await panel.boundingBox()
  const dividerBox = await divider.boundingBox()
  assert.ok(initialPanel && dividerBox)
  const position = center(dividerBox)
  await page.mouse.move(position.x, position.y)
  await page.mouse.down()
  await page.mouse.move(position.x - 80, position.y)
  await page.mouse.up()
  const draggedPanel = await panel.boundingBox()
  assert.ok(draggedPanel)
  assert.ok(draggedPanel.width > initialPanel.width)
  assert.equal((await canvas.boundingBox())?.width, before.width)

  await divider.focus()
  await divider.press("ArrowLeft")
  const widenedPanel = await panel.boundingBox()
  assert.ok(widenedPanel && widenedPanel.width > draggedPanel.width)
  await divider.press("ArrowRight")
  const narrowedPanel = await panel.boundingBox()
  assert.ok(narrowedPanel && narrowedPanel.width < widenedPanel.width)

  const outputSize = panel.getByText(/^\d+ × \d+px$/)
  const originalSize = await outputSize.textContent()
  assert.ok(originalSize)
  await panel.getByRole("button", { name: "내보내기 범위 편집" }).click()
  const editor = page.getByRole("dialog", { name: "내보내기 범위 편집" })
  await editor.waitFor({ state: "visible" })
  const rangePreview = editor.getByRole("region", { name: "내보내기 미리보기 이동" })
  const applyButton = editor.getByRole("button", { name: "적용", exact: true })
  const [previewBox, applyBox] = await Promise.all([rangePreview.boundingBox(), applyButton.boundingBox()])
  assert.ok(previewBox && applyBox)
  assert.ok(Math.abs((previewBox.x + previewBox.width) - (applyBox.x + applyBox.width)) <= 1)
  const handle = editor.getByRole("button", { name: "내보내기 범위 오른쪽 아래 조절" })
  const originalHandle = await handle.boundingBox()
  assert.ok(originalHandle)
  const handleCenter = center(originalHandle)
  await page.mouse.move(handleCenter.x, handleCenter.y)
  await page.mouse.down()
  await page.mouse.move(handleCenter.x - 40, handleCenter.y - 30)
  await page.mouse.up()
  await editor.getByRole("button", { name: "취소", exact: true }).click()
  await editor.waitFor({ state: "hidden" })
  assert.equal(await outputSize.textContent(), originalSize)
  const previewTrigger = panel.getByRole("button", { name: "내보내기 범위 편집" })
  await waitForFocus(page, "내보내기 범위 편집")

  await previewTrigger.click()
  await editor.waitFor({ state: "visible" })
  const reopenedHandle = await handle.boundingBox()
  assert.ok(reopenedHandle)
  const reopenedCenter = center(reopenedHandle)
  await page.mouse.move(reopenedCenter.x, reopenedCenter.y)
  await page.mouse.down()
  await page.mouse.move(reopenedCenter.x - 40, reopenedCenter.y - 30)
  await page.mouse.up()
  await editor.getByRole("button", { name: "적용", exact: true }).click()
  await editor.waitFor({ state: "hidden" })
  await page.waitForFunction((size) => document.body.textContent?.includes(size) === false, originalSize)
  assert.notEqual(await outputSize.textContent(), originalSize)
  await waitForFocus(page, "내보내기 범위 편집")

  await previewTrigger.click()
  await editor.waitFor({ state: "visible" })
  const appliedHandle = await handle.boundingBox()
  assert.ok(appliedHandle && appliedHandle.x < originalHandle.x)
  await editor.getByRole("button", { name: "취소", exact: true }).click()
  await editor.waitFor({ state: "hidden" })
  await panel.getByRole("button", { name: "미리보기 확대" }).click()
  const panelZoom = panel.getByRole("status", { name: "현재 미리보기 배율" })
  assert.equal(await panelZoom.textContent(), "125%")
  await previewTrigger.hover()
  const zoomedPreview = await previewTrigger.boundingBox()
  assert.ok(zoomedPreview)
  const previewCenter = center(zoomedPreview)
  await page.mouse.move(previewCenter.x, previewCenter.y)
  await page.mouse.down()
  await page.mouse.move(previewCenter.x - 30, previewCenter.y - 20, { steps: 3 })
  await page.mouse.up()
  assert.equal(await editor.isVisible(), false)
  await previewTrigger.click()
  await editor.waitFor({ state: "visible" })
  await page.keyboard.press("Escape")
  await editor.waitFor({ state: "hidden" })
  await waitForFocus(page, "내보내기 범위 편집")
  await panel.getByRole("button", { name: "범위 초기화" }).click()
  assert.equal(await outputSize.textContent(), originalSize)
  assert.equal(await panelZoom.textContent(), "125%")
  await panel.getByRole("button", { name: "이미지 내보내기 닫기" }).click()
  await panel.waitFor({ state: "hidden" })
  await waitForFocus(page, "이미지 내보내기")
})

test("JPG 품질을 바꾼 뒤 PNG와 SVG에서는 100으로 고정하고 JPG 값은 복원한다", async (t) => {
  const page = await openEditor(t)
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
