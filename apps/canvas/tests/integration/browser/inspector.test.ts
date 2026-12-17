import assert from "node:assert/strict"
import type { BrowserContext, Locator, Page } from "@playwright/test"
import {
  badgeGap,
  badgeHeight,
  type Asset,
  type ImageGroup,
  type Memo,
  type MemoUpdate,
  type Placement,
  type Project,
} from "@/entities/project"
import {
  findCanvasColorBounds,
  hasCanvasColor,
  readCanvasPixelAt,
  rectCenter,
  type CanvasBox,
} from "../../support/playwright/canvas-probe.ts"
import { fillHexColor, fitCanvasView, waitForInputValue } from "../../support/playwright/controls.ts"
import { isZipHeader, readZipManifest, saveArchiveZip } from "../../support/playwright/downloads.ts"
import { expect, test, type OpenContext } from "../../support/playwright/fixtures.ts"
import { createSolidPngBuffer, uploadImagesViaChooser, type RgbColor } from "../../support/playwright/image-assets.ts"
import { paintedFrame, waitForStableBox } from "../../support/playwright/timing.ts"

type Color = RgbColor
type Image = { name: string; color: Color }

async function openEditor(openContext: OpenContext, viewport: { width: number; height: number }, hasTouch = false) {
  const context = await openContext({ viewport, hasTouch, deviceScaleFactor: 1 })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  await page.goto("/")
  await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
  await page.waitForURL("**/projects/*")
  return { context, page }
}

async function imageFiles(page: Page, images: readonly Image[], size = { width: 120, height: 90 }) {
  const files: { name: string; mimeType: string; buffer: Buffer }[] = []
  for (const { name, color } of images) {
    const buffer = await createSolidPngBuffer(page, size, color)
    files.push({ name, mimeType: "image/png", buffer })
  }
  return files
}

async function upload(page: Page, images: readonly Image[], size = { width: 120, height: 90 }) {
  await uploadImagesViaChooser(page, images, { defaultSize: size })
}

async function canvasBox(page: Page) {
  const canvas = page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas").first()
  await canvas.waitFor({ state: "visible" })
  const box = await canvas.boundingBox()
  assert.ok(box)
  return box
}

async function imageBounds(page: Page, color: Color, tolerance = 0): Promise<CanvasBox> {
  return findCanvasColorBounds(page, color, { tolerance, minAlpha: 1 })
}

async function findFirstColorPoint(page: Page, color: Color, tolerance = 0) {
  const box = await canvasBox(page)
  const handle = await page.waitForFunction(
    ({ target, maxDiff }) => {
      const layers = document.querySelectorAll<HTMLCanvasElement>('[role="region"][aria-label="캔버스"] canvas')
      const reference = layers[0]
      if (!reference || reference.width === 0 || reference.height === 0) return null
      let context: CanvasRenderingContext2D | null = null
      if (layers.length === 1) {
        context = reference.getContext("2d")
      } else {
        const buffer = document.createElement("canvas")
        buffer.width = reference.width
        buffer.height = reference.height
        const composite = buffer.getContext("2d", { willReadFrequently: true })
        if (composite) {
          for (const layer of layers) {
            if (layer.width > 0 && layer.height > 0) {
              composite.drawImage(layer, 0, 0, reference.width, reference.height)
            }
          }
          context = composite
        }
      }
      if (!context) return null
      const { width, height } = reference
      const { data } = context.getImageData(0, 0, width, height)
      for (let y = 0; y < height; y++) {
        const rowOffset = y * width
        for (let x = 0; x < width; x++) {
          const offset = (rowOffset + x) * 4
          if (data[offset + 3] === 0) continue
          if (Math.abs(data[offset] - target[0]) > maxDiff) continue
          if (Math.abs(data[offset + 1] - target[1]) > maxDiff) continue
          if (Math.abs(data[offset + 2] - target[2]) > maxDiff) continue
          return { xRatio: x / width, yRatio: y / height }
        }
      }
      return null
    },
    { target: color, maxDiff: tolerance },
  )
  try {
    const ratio = await handle.jsonValue()
    assert.ok(ratio)
    return {
      x: box.x + (ratio.xRatio * box.width),
      y: box.y + (ratio.yRatio * box.height),
    }
  } finally {
    await handle.dispose()
  }
}

async function clearMobileSelectionIfVisible(page: Page) {
  const clearButton = page.getByRole("button", { name: "선택 해제", exact: true })
  if (await clearButton.isVisible()) {
    await clearButton.tap()
  }
}

async function fitImage(page: Page, color: Color, tolerance = 0) {
  await imageBounds(page, color, tolerance)
  await clearMobileSelectionIfVisible(page)
  await fitCanvasView(page)
  await paintedFrame(page)
  return imageBounds(page, color, tolerance)
}

function detailPanel(page: Page, mobile: boolean, label: "이미지 상세" | "그룹 상세" | "메모 상세" = "이미지 상세") {
  return page.getByRole(mobile ? "dialog" : "complementary", { name: label, exact: true })
}

function dockDetailTrigger(page: Page) {
  return page.getByRole("toolbar", { name: "캔버스 도구 모음", exact: true }).getByRole("button", { name: "상세", exact: true })
}

async function setColorHex(page: Page, trigger: Locator, dialogName: string, hex: string) {
  await trigger.click()
  const dialog = page.getByRole("dialog", { name: dialogName, exact: true })
  await dialog.waitFor({ state: "visible" })
  const code = dialog.getByRole("textbox", { name: "HEX", exact: true })
  await fillHexColor(code, hex)
  await page.keyboard.press("Escape")
  await dialog.waitFor({ state: "hidden" })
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
        type: "touchMove", touchPoints: [{ x: x + (delta.x * fraction), y: y + (delta.y * fraction) }],
      })
      if (steps > 2) await paintedFrame(page, 1)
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
  assert.ok(control)
  try {
    await control.waitForElementState("stable")
  } finally {
    await control.dispose()
  }
  const deadline = Date.now() + 5000
  let previous: { x: number; y: number } | undefined
  while (Date.now() < deadline) {
    const box = await target.boundingBox()
    if (box) {
      const x = box.x + (box.width / 2)
      const y = box.y + (box.height / 2)
      const hit = await target.evaluate((element, point) => {
        const front = document.elementFromPoint(point.x, point.y)
        return Boolean(front && element.contains(front))
      }, { x, y })
      if (hit) {
        if (previous && Math.abs(previous.x - x) < 0.5 && Math.abs(previous.y - y) < 0.5) return { x, y }
        previous = { x, y }
      } else {
        previous = undefined
      }
    } else {
      previous = undefined
    }
    await paintedFrame(page)
  }
  throw new Error("Touch target is not reachable")
}

async function expandInspectorFrom(target: Locator, panel: Locator) {
  const page = target.page()
  const close = panel.getByRole("button", { name: "상세 닫기", exact: true })
  const before = await stableTouchPoint(close)
  const { x, y } = await stableTouchPoint(target)
  await panWithTouch(page.context(), page, x, y, { x: 0, y: -y * 0.9 }, 12)
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const box = await close.boundingBox()
    if (box && (box.y + (box.height / 2)) < (before.y - 24)) break
    await paintedFrame(page)
  }
  await waitForStableBox(close)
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

async function addAndOpenCanvasMemo(tab: Page, mobile = false) {
  if (mobile) {
    await clearMobileSelectionIfVisible(tab)
  }
  const addMemo = tab.getByRole("button", { name: "메모 추가", exact: true })
  if (mobile) {
    await addMemo.tap()
    const key = tab.getByRole("button", { name: "메모 편집", exact: true })
    await key.waitFor({ state: "visible" })
    const box = await key.boundingBox()
    assert.ok(box)
    await tab.touchscreen.tap(box.x + (box.width / 2), box.y + (box.height / 2))
  } else {
    await addMemo.click()
    const memoTray = tab.getByRole("toolbar", { name: "메모 도구", exact: true })
    await memoTray.waitFor({ state: "visible" })
    await memoTray.getByRole("button", { name: "메모 편집", exact: true }).click()
  }
  const memo = tab.getByRole("region", { name: "캔버스", exact: true }).getByRole("textbox", { name: "메모", exact: true })
  await memo.waitFor({ state: "visible" })
  return memo
}

async function openExistingCanvasMemo(tab: Page, mobile = false, memoColor: Color = [255, 255, 255]) {
  if (mobile) {
    await clearMobileSelectionIfVisible(tab)
  }
  await fitCanvasView(tab)
  await paintedFrame(tab)
  const bounds = await imageBounds(tab, memoColor)
  const pt = rectCenter(bounds)
  if (mobile) {
    await tab.touchscreen.tap(pt.x, pt.y)
  } else {
    await tab.mouse.click(pt.x, pt.y)
    const memoTray = tab.getByRole("toolbar", { name: "메모 도구", exact: true })
    await memoTray.waitFor({ state: "visible" })
    await memoTray.getByRole("button", { name: "메모 편집", exact: true }).click()
  }
  const memo = tab.getByRole("region", { name: "캔버스", exact: true }).getByRole("textbox", { name: "메모", exact: true })
  await memo.waitFor({ state: "visible" })
  return memo
}

async function waitForBody(tab: Page, body: string) {
  const memo = tab.getByRole("region", { name: "캔버스", exact: true }).getByRole("textbox", { name: "메모", exact: true })
  await waitForInputValue(memo, body)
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
    if (layout.hasTouch) {
      await clearMobileSelectionIfVisible(page)
    }
    assert.equal(await toolbarAdd.isVisible(), true)
    assert.equal(await exportImage.isEnabled(), true)
    if (layout.hasTouch) await exportImage.tap()
    else await exportImage.click()
    await page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
      .getByRole("img", { name: "내보내기 미리보기", exact: true }).waitFor()
  })
}

test("데스크톱에서 이미지 선택으로 도구 트래이와 상세 패널을 열고 라벨, 테두리와 초점 복귀를 검증한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "portrait.png", color }])
  const bounds = await fitImage(page, color)
  const panel = detailPanel(page, false)
  const tray = page.getByRole("toolbar", { name: "이미지 도구", exact: true })

  await page.mouse.click(bounds.x - 16, bounds.y + (bounds.height / 2))
  assert.equal(await panel.isVisible(), false)
  assert.equal(await tray.isVisible(), false)
  const workSurface = page.getByRole("region", { name: "캔버스", exact: true })
  const beforeOpen = await workSurface.boundingBox()
  assert.ok(beforeOpen)

  const point = rectCenter(bounds)
  await page.mouse.click(point.x, point.y)
  await tray.waitFor({ state: "visible" })
  assert.equal(await panel.isVisible(), false)
  await tray.getByRole("button", { name: "상세", exact: true }).click()
  await panel.waitFor({ state: "visible" })
  assert.deepEqual(await workSurface.boundingBox(), beforeOpen)

  assert.equal(await panel.getByText("portrait.png", { exact: true }).count(), 0)
  assert.equal(await panel.getByRole("slider", { name: "배치 비율" }).count(), 0)
  assert.equal(await panel.getByRole("tab").count(), 0)
  assert.equal(await panel.getByRole("switch", { name: "메모 표시" }).count(), 0)

  const labelInput = panel.getByRole("textbox", { name: "이미지 라벨", exact: true })
  assert.equal(await labelInput.getAttribute("placeholder"), "1")
  await labelInput.fill("기준 라벨")
  await labelInput.press("Enter")
  await waitForInputValue(labelInput, "기준 라벨")
  assert.equal((await savedObjects(page)).placements[0]?.label, "기준 라벨")

  await labelInput.fill("   ")
  await labelInput.blur()
  await waitForInputValue(labelInput, "")
  assert.equal((await savedObjects(page)).placements[0]?.label, undefined)

  const borderCheck = panel.getByRole("checkbox", { name: "테두리 표시", exact: true })
  const borderWidth = panel.getByRole("spinbutton", { name: "테두리 굵기", exact: true })
  const borderColor = panel.getByRole("button", { name: "테두리 색상", exact: true })
  assert.equal(await borderCheck.isChecked(), true)
  await borderCheck.click()
  assert.equal(await borderWidth.isDisabled(), true)
  assert.equal(await borderColor.isDisabled(), true)
  await borderCheck.click()
  await borderWidth.fill("4")
  await borderWidth.press("Enter")
  await setColorHex(page, borderColor, "테두리 색상", "#2563EB")
  assert.deepEqual((await savedObjects(page)).placements[0]?.border, { enabled: true, width: 4, color: "#2563EB" })

  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const startingWidth = Number(await width.inputValue())
  const rightHandle = workSurface.getByRole("button", { name: "이미지 오른쪽 조절점", exact: true })
  await rightHandle.focus()
  await rightHandle.press("ArrowDown")
  assert.equal(Number(await width.inputValue()), startingWidth)
  await rightHandle.press("ArrowRight")
  await waitForInputValue(width, String(startingWidth + 1))

  await panel.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await panel.waitFor({ state: "hidden" })
  const trigger = dockDetailTrigger(page)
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
  await tools.getByRole("button", { name: "상세", exact: true }).click()
  await tools.waitFor({ state: "hidden" })
  await panel.getByRole("button", { name: "상세 닫기", exact: true }).click()
  assert.equal(await more.evaluate((element) => document.activeElement === element), true)
})

async function openSizePanel(page: Page, mobile = false) {
  const color: Color = [23, 129, 160]
  await upload(page, [{ name: "square.png", color }], { width: 500, height: 500 })
  const point = rectCenter(await fitImage(page, color))
  if (mobile) {
    await page.touchscreen.tap(point.x, point.y)
    await page.getByRole("button", { name: "상세", exact: true }).tap()
  } else {
    await page.mouse.dblclick(point.x, point.y)
  }
  const panel = detailPanel(page, mobile)
  await panel.waitFor({ state: "visible" })
  return panel
}

async function expectPlacementSize(panel: Locator, width: number, height: number) {
  const widthInput = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const heightInput = panel.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })
  await waitForInputValue(widthInput, String(width))
  await waitForInputValue(heightInput, String(height))
}

test("치수 입력을 확정하면 비율 유지 체크박스에 따라 다른 치수가 바뀐다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const panel = await openSizePanel(page)
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const height = panel.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })
  await width.fill("562.95")
  await width.press("Enter")
  await expectPlacementSize(panel, 562.95, 562.95)
  await height.fill("450")
  await height.press("Tab")
  await expectPlacementSize(panel, 450, 450)

  const keepRatio = panel.getByRole("checkbox", { name: "비율 유지", exact: true })
  assert.equal(await keepRatio.isChecked(), true)
  await keepRatio.click()
  assert.equal(await keepRatio.isChecked(), false)
  await height.fill("700")
  await height.press("Enter")
  await expectPlacementSize(panel, 450, 700)

  await panel.getByRole("button", { name: "원본 크기로 되돌리기", exact: true }).click()
  await expectPlacementSize(panel, 500, 500)
})

test("저장이 지연되는 동안 치수를 변경했다가 되돌려도 마지막 치수를 저장한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const panel = await openSizePanel(page)
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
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
    await width.fill("600")
    await width.press("Enter")
    await expectPlacementSize(panel, 600, 600)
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
  const point = rectCenter(await fitImage(page, [23, 129, 160]))
  await page.mouse.dblclick(point.x, point.y)
  await expectPlacementSize(panel, 500, 500)
})

test("데스크톱에서 독립 메모를 마크다운과 커스텀 스크롤바로 편집하고 다시 열어 저장값을 읽는다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  await page.getByRole("button", { name: "메모 추가", exact: true }).click()
  const memoTray = page.getByRole("toolbar", { name: "메모 도구", exact: true })
  await memoTray.waitFor({ state: "visible" })
  await memoTray.getByRole("button", { name: "상세", exact: true }).click()

  const panel = detailPanel(page, false, "메모 상세")
  await panel.waitFor({ state: "visible" })
  const memo = panel.getByRole("textbox", { name: "메모", exact: true })
  const markdownBody = `# 제목\n> 인용\n- 목록\n**강조**와 \`code\`\n${"추가 줄\n".repeat(16)}`
  await memo.fill(markdownBody)
  await waitForMemoSave(page)

  const headingText = panel.getByText("제목", { exact: true })
  const strongText = panel.getByText("**강조**", { exact: true })
  const codeText = panel.getByText("`code`", { exact: true })
  await headingText.waitFor({ state: "visible" })
  await strongText.waitFor({ state: "visible" })
  await codeText.waitFor({ state: "visible" })
  const headingStyle = await headingText.evaluate((element) => {
    const computed = getComputedStyle(element)
    return {
      fontWeight: Number(computed.fontWeight),
      textShadow: computed.textShadow,
      color: computed.color,
    }
  })
  const strongStyle = await strongText.evaluate((element) => {
    const computed = getComputedStyle(element)
    return {
      fontWeight: Number(computed.fontWeight),
      fontStyle: computed.fontStyle,
      textShadow: computed.textShadow,
    }
  })
  const codeBackground = await codeText.evaluate((element) => getComputedStyle(element).backgroundColor)
  assert.equal(headingStyle.fontWeight, 400)
  assert.notEqual(headingStyle.textShadow, "none")
  assert.equal(strongStyle.fontWeight, 400)
  assert.notEqual(strongStyle.textShadow, "none")
  assert.equal(strongStyle.fontStyle, "normal")
  assert.notEqual(codeBackground, "rgba(0, 0, 0, 0)")
  assert.notEqual(codeBackground, "transparent")
  for (const marker of ["# ", "> ", "- "]) {
    const markerElement = panel.getByText(marker, { exact: true })
    await markerElement.waitFor({ state: "visible" })
    const markerColor = await markerElement.evaluate((element) => getComputedStyle(element).color)
    assert.notEqual(markerColor, headingStyle.color)
  }
  await panel.getByRole("scrollbar", { name: "스크롤바", exact: true }).waitFor({ state: "visible" })

  await panel.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await panel.waitFor({ state: "hidden" })

  await page.reload()
  const canvasMemo = await openExistingCanvasMemo(page)
  assert.equal(await canvasMemo.inputValue(), markdownBody)
  await canvasMemo.press("Escape")
  await canvasMemo.waitFor({ state: "hidden" })
  const canvasArea = page.getByLabel("캔버스 작업 영역", { exact: true })
  assert.equal(await canvasArea.evaluate((element) => document.activeElement === element), true)
})

test("두 탭에서 독립 메모의 반복된 글자 중 서로 다른 위치를 지우면 두 삭제가 모두 저장된다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 1440, height: 900 })
  const first = await addAndOpenCanvasMemo(page)
  const repeated = "가가가가"
  await first.fill(repeated)
  await waitForMemoSave(page)

  const other = await context.newPage()
  other.setDefaultTimeout(5000)
  await other.goto(page.url())
  const second = await openExistingCanvasMemo(other)
  await waitForBody(other, repeated)

  await Promise.all([
    first.evaluate((memo: HTMLTextAreaElement) => memo.setSelectionRange(0, 0)),
    second.evaluate((memo: HTMLTextAreaElement) => memo.setSelectionRange(memo.value.length - 1, memo.value.length)),
  ])
  await Promise.all([first.press("Delete"), second.press("Backspace")])

  const expected = repeated.slice(1, -1)
  await Promise.all([waitForBody(page, expected), waitForBody(other, expected)])
  await other.reload()
  await openExistingCanvasMemo(other)
  await waitForBody(other, expected)
})

test("늦거나 중복된 알림을 받아도 최신 독립 메모를 유지하고 놓친 편집과 저장 대기 중인 입력을 합친다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 1440, height: 900 })
  const first = await addAndOpenCanvasMemo(page)
  const initial = "참고 이미지"
  await first.fill(initial)
  await waitForMemoSave(page)

  const other = await context.newPage()
  other.setDefaultTimeout(5000)
  await other.goto(page.url())
  const second = await openExistingCanvasMemo(other)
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
  await openExistingCanvasMemo(other)
  await waitForBody(other, merged)
})

test("두 이미지를 그룹으로 묶어 수평·수직 배치, 라벨, 테두리와 통합 z-순서 겹침을 검증하고 해제할 수 있다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const red: Color = [220, 30, 40]
  const blue: Color = [35, 70, 220]
  const green: Color = [30, 180, 60]
  await upload(page, [
    { name: "red.png", color: red },
    { name: "blue.png", color: blue },
  ])
  const redBounds = await fitImage(page, red)
  const blueBounds = await imageBounds(page, blue)

  const startX = Math.min(redBounds.x, blueBounds.x) - 24
  const startY = Math.min(redBounds.y, blueBounds.y) - 36
  const endX = Math.max(redBounds.x + redBounds.width, blueBounds.x + blueBounds.width) + 24
  const endY = Math.max(redBounds.y + redBounds.height, blueBounds.y + blueBounds.height) + 24
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(endX, endY, { steps: 6 })
  await page.mouse.up()

  await page.getByRole("button", { name: "그룹 만들기", exact: true }).click()
  const groupTray = page.getByRole("toolbar", { name: "그룹 도구", exact: true })
  await groupTray.waitFor({ state: "visible" })
  await groupTray.getByRole("button", { name: "상세", exact: true }).click()

  const panel = detailPanel(page, false, "그룹 상세")
  await panel.waitFor({ state: "visible" })
  const labelInput = panel.getByRole("textbox", { name: "그룹 라벨", exact: true })
  assert.equal(await labelInput.getAttribute("placeholder"), "그룹 1")
  await labelInput.fill("비교 그룹")
  await labelInput.press("Enter")
  const widthInput = panel.getByRole("spinbutton", { name: "테두리 굵기", exact: true })
  await widthInput.fill("6")
  await widthInput.press("Enter")
  await setColorHex(page, panel.getByRole("button", { name: "테두리 색상", exact: true }), "테두리 색상", "#2563EB")

  await panel.getByRole("button", { name: "수평 배치", exact: true }).click()
  await page.waitForFunction(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("canvas")
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      const all = await new Promise<Placement[]>((resolve, reject) => {
        const req = db.transaction("placements").objectStore("placements").getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      return all.length === 2 && all[0].y === all[1].y && all[0].x !== all[1].x
    } finally {
      db.close()
    }
  })

  await panel.getByRole("button", { name: "수직 배치", exact: true }).click()
  await page.waitForFunction(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("canvas")
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      const all = await new Promise<Placement[]>((resolve, reject) => {
        const req = db.transaction("placements").objectStore("placements").getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      return all.length === 2 && all[0].x === all[1].x && all[0].y !== all[1].y
    } finally {
      db.close()
    }
  })

  const grouped = await savedObjects(page)
  assert.equal(grouped.groups.length, 1)
  assert.equal(grouped.groups[0].label, "비교 그룹")
  assert.deepEqual(grouped.groups[0].border, { enabled: true, width: 6, color: "#2563EB" })
  await panel.getByRole("button", { name: "상세 닫기", exact: true }).click()

  await upload(page, [{ name: "green.png", color: green }])
  const greenBounds = await fitImage(page, green)
  const targetRed = await imageBounds(page, red)
  const greenCenter = rectCenter(greenBounds)
  const redCenter = rectCenter(targetRed)
  await page.mouse.move(greenCenter.x, greenCenter.y)
  await page.mouse.down()
  await page.mouse.move(redCenter.x, redCenter.y, { steps: 8 })
  await page.mouse.up()
  await paintedFrame(page)

  const pixel = await readCanvasPixelAt(page, redCenter)
  assert.deepEqual(pixel.slice(0, 3), [...green])

  const withExternal = await savedObjects(page)
  const greenRecord = withExternal.placements.find(({ name }) => name === "green.png")
  assert.ok(greenRecord && greenRecord.zIndex > withExternal.groups[0].zIndex)

  const blueSpot = await imageBounds(page, blue)
  const blueCenter = rectCenter(blueSpot)
  await page.mouse.click(blueCenter.x, blueCenter.y)
  await groupTray.waitFor({ state: "visible" })
  await groupTray.getByRole("button", { name: "그룹 해제", exact: true }).click()
  await page.waitForFunction(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("canvas")
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      const count = await new Promise<number>((resolve, reject) => {
        const req = db.transaction("groups").objectStore("groups").count()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      return count === 0
    } finally {
      db.close()
    }
  })
  const ungrouped = await savedObjects(page)
  assert.equal(ungrouped.groups.length, 0)
  assert.equal(ungrouped.placements.length, 3)
  assert.equal(ungrouped.placements.every((item) => item.groupId === undefined), true)
})

test("복사 후 붙여넣기는 원래 라벨을 접미사 없이 유지하고 계단식으로 배치한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "copy.png", color }])
  const bounds = await fitImage(page, color)
  const boundsCenter = rectCenter(bounds)
  await page.mouse.dblclick(boundsCenter.x, boundsCenter.y)
  const panel = detailPanel(page, false)
  await panel.waitFor({ state: "visible" })
  const labelInput = panel.getByRole("textbox", { name: "이미지 라벨", exact: true })
  await labelInput.fill("원본 라벨")
  await labelInput.press("Enter")
  await panel.getByRole("button", { name: "상세 닫기", exact: true }).click()

  const stage = page.getByLabel("캔버스 작업 영역", { exact: true })
  await stage.focus()
  await page.keyboard.press("Control+c")
  await page.keyboard.press("Control+v")
  await page.waitForFunction(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("canvas")
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      const count = await new Promise<number>((resolve, reject) => {
        const req = db.transaction("placements").objectStore("placements").count()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      return count === 2
    } finally {
      db.close()
    }
  })

  await page.keyboard.press("Control+v")
  await page.waitForFunction(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("canvas")
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    try {
      const count = await new Promise<number>((resolve, reject) => {
        const req = db.transaction("placements").objectStore("placements").count()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      return count === 3
    } finally {
      db.close()
    }
  })

  const saved = await savedObjects(page)
  const ordered = [...saved.placements].sort((a, b) => a.zIndex - b.zIndex)
  assert.deepEqual(ordered.map((item) => item.label), ["원본 라벨", "원본 라벨", "원본 라벨"])
  assert.ok(ordered[1].x > ordered[0].x && ordered[1].y > ordered[0].y)
  assert.ok(ordered[2].x > ordered[1].x && ordered[2].y > ordered[1].y)
})

test("1440px에서 전체 보기를 누르면 열린 상세 패널이 이미지를 가리지 않는다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 }, false)
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "fit.png", color }], { width: 1040, height: 500 })
  const initial = await fitImage(page, color)

  const initialCenter = rectCenter(initial)
  await page.mouse.dblclick(initialCenter.x, initialCenter.y)
  const panel = detailPanel(page, false)
  await panel.waitFor({ state: "visible" })
  assert.deepEqual(await imageBounds(page, color), initial)

  await fitImage(page, color)
  const box = await canvasBox(page)
  const localContent = await page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas").first().evaluate((node) => {
    if (!(node instanceof HTMLCanvasElement)) throw new Error("Canvas is unavailable")
    const context = node.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    const { width, height } = node
    const { data } = context.getImageData(0, 0, width, height)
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
    return bounds
  })
  const content = {
    left: box.x + localContent.left,
    top: box.y + localContent.top,
    right: box.x + localContent.right,
    bottom: box.y + localContent.bottom,
  }
  const position = await panel.boundingBox()
  assert.ok(position)
  assert.ok(content.right > content.left && content.bottom > content.top)
  assert.ok(content.right <= position.x || content.bottom <= position.y ||
    content.left >= position.x + position.width || content.top >= position.y + position.height,
  `그려진 작업 범위 ${JSON.stringify(content)}가 상세 패널 ${JSON.stringify(position)}에 겹쳤다`)
})

test("모바일 상세 시트의 두 높이에서 상단 조작을 숨기고 닫으면 포커스와 ZIP 저장을 복원한다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "mobile.png", color }])
  const fittedBounds = await fitImage(page, color)
  const boundsCenter = rectCenter(fittedBounds)
  await page.touchscreen.tap(boundsCenter.x, boundsCenter.y)
  const bounds = await imageBounds(page, color)

  const trigger = page.getByRole("button", { name: "상세", exact: true })
  const files = page.getByRole("button", { name: "파일 메뉴", exact: true })
  const headerControls = [
    page.getByRole("link", { name: "프로젝트 목록", exact: true }),
    page.getByRole("heading", { level: 1 }),
    page.getByRole("button", { name: "프로젝트 제목 수정", exact: true }),
    page.getByRole("button", { name: "이미지 내보내기", exact: true }),
    files,
  ]
  const headerElements = await Promise.all(headerControls.map(async (control) => {
    const handle = await control.elementHandle()
    assert.ok(handle)
    return handle
  }))
  const visibleHeader = () => page.evaluate((elements) => elements.map((element) =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true })), headerElements)
  const fit = page.getByRole("button", { name: "전체 보기", exact: true })
  const stage = page.getByRole("region", { name: "캔버스", exact: true })
  const filesPoint = await stableTouchPoint(files)
  const stageBox = await stage.boundingBox()
  assert.ok(stageBox)

  assert.deepEqual(await visibleHeader(), headerControls.map(() => true))
  await trigger.tap()
  const panel = detailPanel(page, true)
  const close = panel.getByRole("button", { name: "상세 닫기", exact: true })
  const labelHeading = panel.getByRole("heading", { name: "라벨", exact: true })
  const focus = page.locator(":focus")
  await close.and(focus).waitFor({ timeout: 2000 })
  const compactClose = await stableTouchPoint(close)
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
  const canvasY = (stageBox.y + compactClose.y) / 2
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
  const afterBounds = await imageBounds(page, color)
  assert.deepEqual(afterBounds, bounds)
  assert.equal(await panel.isVisible(), true)

  const afterBackgroundGestures = await stableTouchPoint(close)
  assert.deepEqual(afterBackgroundGestures, beforeBackgroundGestures)

  await expandInspectorFrom(labelHeading, panel)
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
  const closedBounds = await imageBounds(page, color)
  assert.deepEqual(closedBounds, bounds)
  for (const control of headerControls) await control.waitFor()
  assert.deepEqual(await visibleHeader(), headerControls.map(() => true))

  await trigger.tap()
  await expandInspectorFrom(labelHeading, panel)
  const expandedHeading = await stableTouchPoint(labelHeading)
  const bottom = await page.evaluate(() => innerHeight - 2)
  await panWithTouch(context, page, expandedHeading.x, expandedHeading.y, { x: 0, y: bottom - expandedHeading.y }, 12)
  await panel.waitFor({ state: "hidden" })
  await trigger.and(focus).waitFor()
  for (const control of headerControls) await control.waitFor()
  assert.deepEqual(await visibleHeader(), headerControls.map(() => true))
  const finalBounds = await imageBounds(page, color)
  assert.deepEqual(finalBounds, bounds)

  const archive = await saveArchiveZip(page, { compact: true })
  assert.match(archive.filename, /\.nwlee\.zip$/)
  assert.equal(isZipHeader(archive.bytes), true)

  for (let gesture = 0; gesture < 10; gesture++) await panWithTouch(context, page, canvasX, canvasY)
  await paintedFrame(page)
  assert.equal(await hasCanvasColor(page, color, { tolerance: 0, minAlpha: 1 }), false)
  await clearMobileSelectionIfVisible(page)
  await fit.tap()
  const refitBounds = await imageBounds(page, color)
  assert.deepEqual(refitBounds, fittedBounds)

  await page.getByLabel("선택", { exact: true }).click()
  const memo = await addAndOpenCanvasMemo(page, true)
  assert.equal(await memo.evaluate((element) => document.activeElement === element), true)
  await memo.fill("모바일 메모")
  await memo.press("Escape")
  await waitForMemoSave(page)
  const reopened = await openExistingCanvasMemo(page, true)
  assert.equal(await reopened.inputValue(), "모바일 메모")
})

for (const { input, outside } of [
  { input: "X 버튼", outside: false },
  { input: "시트 바깥", outside: true },
]) {
  test(`일반 모션에서 ${input}을 탭하면 상세 시트와 오버레이가 첫 프레임에 사라진다`, async ({ openContext }) => {
    const { page } = await openEditor(openContext, { width: 390, height: 844 }, true)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const color: Color = [145, 65, 185]
    await upload(page, [{ name: "mobile.png", color }])
    const fittedBounds = await fitImage(page, color)
    const image = rectCenter(fittedBounds)
    await page.touchscreen.tap(image.x, image.y)
    const bounds = await imageBounds(page, color)

    const trigger = page.getByRole("button", { name: "상세", exact: true })
    const clearSelection = page.getByRole("button", { name: "선택 해제", exact: true })
    const files = page.getByRole("button", { name: "파일 메뉴", exact: true })
    const filesPoint = await stableTouchPoint(files)
    const filesButton = await files.elementHandle()
    assert.ok(filesButton)

    await trigger.tap()
    const panel = detailPanel(page, true)
    const close = panel.getByRole("button", { name: "상세 닫기", exact: true })
    const point = outside ? filesPoint : await stableTouchPoint(close)
    const sheet = await panel.elementHandle()
    assert.ok(sheet)
    await sheet.waitForElementState("stable")
    assert.equal(await clearSelection.isVisible(), false)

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
    await clearSelection.waitFor()
    assert.equal(await page.getByRole("menu", { name: "파일 메뉴", exact: true }).count(), 0)
    assert.deepEqual(await imageBounds(page, color), bounds)
  })
}

test("모바일 상세 시트는 스와이프 도중 드러난 영역에 불투명도를 표시하고 펼친 핸들을 탭해도 높이를 유지한다", async ({ openContext }) => {
  const viewport = { width: 390, height: 844 }
  const { context, page } = await openEditor(openContext, viewport, true)
  const panel = await openSizePanel(page, true)
  const surface = page.getByRole("region", { name: "하단 시트", exact: true })
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const opacity = panel.getByRole("spinbutton", { name: "불투명도 (%)", exact: true })
  await stableTouchPoint(width)

  const [initialSurface, initialWidth, initialOpacity] = await Promise.all([
    surface.boundingBox(), width.boundingBox(), opacity.boundingBox(),
  ])
  assert.ok(initialSurface && initialWidth && initialOpacity)

  const x = initialSurface.x + (initialSurface.width / 2)
  const y = initialSurface.y + 12
  const clippedHeight = (initialOpacity.y + initialOpacity.height) - viewport.height
  if (clippedHeight > 0 && clippedHeight < y) {
    const travel = (clippedHeight + y) / 2
    await panWithTouch(context, page, x, y, { x: 0, y: -travel }, 12, async () => {
      await paintedFrame(page)
      const [currentSurface, currentWidth, currentOpacity] = await Promise.all([
        surface.boundingBox(), width.boundingBox(), opacity.boundingBox(),
      ])
      assert.ok(currentSurface && currentWidth && currentOpacity)
      assert.ok(currentSurface.y > 0 && currentSurface.y < initialSurface.y)
      assert.equal(currentWidth.width, initialWidth.width)
      assert.equal(currentWidth.height, initialWidth.height)
      assert.ok(currentOpacity.y > currentSurface.y && (currentOpacity.y + currentOpacity.height) < viewport.height)

      const receivesTouch = await opacity.evaluate((element, point) => (
        element.contains(document.elementFromPoint(point.x, point.y))
      ), { x: currentOpacity.x + (currentOpacity.width / 2), y: currentOpacity.y + (currentOpacity.height / 2) })
      assert.equal(receivesTouch, true)
    })
  }

  await expandInspectorFrom(panel.getByRole("heading", { name: "라벨", exact: true }), panel)
  const expanded = await surface.boundingBox()
  assert.ok(expanded)
  await page.touchscreen.tap(expanded.x + (expanded.width / 2), expanded.y + 12)
  await paintedFrame(page)
  const expandedSurface = await waitForStableBox(surface)
  assert.deepEqual(expandedSurface, expanded)
  assert.ok(expanded.y > 0)
})

async function sheetEdgePixels(page: Page, surfaceY: number) {
  const screenshot = await page.screenshot()
  return page.evaluate(async ({ imageData, surfaceY }) => {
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
      inside: pixel(x, Math.ceil(surfaceY + 44)),
      bottom: [2, 4, 6].map((inset) => pixel(x, canvas.height - inset)),
    }))
  }, { imageData: screenshot.toString("base64"), surfaceY })
}

for (const { direction, initialHeight, nextHeight, travel } of [
  { direction: "위", initialHeight: 764, nextHeight: 868, travel: -180 },
  { direction: "아래", initialHeight: 868, nextHeight: 764, travel: 180 },
]) {
  test(`모바일 상세 시트를 ${direction}로 드래그하는 동안 화면 높이가 바뀌어도 위치와 하단 표시를 유지한다`, async ({ openContext }) => {
    const width = 447
    const { context, page } = await openEditor(openContext, { width, height: initialHeight }, true)
    const panel = await openSizePanel(page, true)
    const heading = panel.getByRole("heading", { name: "라벨", exact: true })
    if (travel > 0) await expandInspectorFrom(heading, panel)
    const surface = page.getByRole("region", { name: "하단 시트", exact: true })
    const start = await stableTouchPoint(heading)
    const session = await context.newCDPSession(page)
    try {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart", touchPoints: [{ x: start.x, y: start.y }],
      })
      for (let step = 1; step <= 12; step++) {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ x: start.x, y: start.y + ((travel * step) / 12) }],
        })
        await paintedFrame(page)
      }
      const [beforeSurface, beforeHeading] = await Promise.all([surface.boundingBox(), heading.boundingBox()])
      assert.ok(beforeSurface && beforeHeading)
      assert.ok(beforeSurface.y > 0 && beforeSurface.y < (initialHeight / 2))
      const beforePixels = await sheetEdgePixels(page, beforeSurface.y)
      for (const edge of beforePixels) {
        for (const pixel of edge.bottom) assert.deepEqual(pixel, edge.inside)
      }

      await page.setViewportSize({ width, height: nextHeight })
      await paintedFrame(page)
      const [afterSurface, afterHeading] = await Promise.all([surface.boundingBox(), heading.boundingBox()])
      assert.ok(afterSurface && afterHeading)
      const afterPixels = await sheetEdgePixels(page, afterSurface.y)
      for (const edge of afterPixels) {
        for (const pixel of edge.bottom) assert.deepEqual(pixel, edge.inside)
      }
      assert.deepEqual(afterPixels.map((edge) => edge.bottom), beforePixels.map((edge) => edge.bottom))
      assert.ok(Math.abs(afterSurface.y - beforeSurface.y) <= 3, JSON.stringify({ beforeSurface, afterSurface }))
      assert.ok(Math.abs(afterHeading.y - beforeHeading.y) <= 3,
        JSON.stringify({ beforeHeading, afterHeading }))
      assert.equal(await surface.evaluate((element, height) => {
        const point = document.elementFromPoint(innerWidth / 2, height - 2)
        return point !== null && element.contains(point)
      }, nextHeight), true, "화면 하단에 시트 표면이 표시되어야 한다")

      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x: start.x, y: start.y + travel + (Math.sign(travel) * 24) }],
      })
      await paintedFrame(page)
      const continuedSurface = await surface.boundingBox()
      assert.ok(continuedSurface)
      assert.ok((continuedSurface.y - afterSurface.y) * Math.sign(travel) > 4,
        JSON.stringify({ afterSurface, continuedSurface }))
    } finally {
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
      await session.detach()
    }
  })
}

test("가로 모바일 화면에서 상세 시트는 오른쪽 너비와 입력 크기를 유지하며 펼쳐진다", async ({ openContext }) => {
  const viewport = { width: 844, height: 390 }
  const { page } = await openEditor(openContext, viewport, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "landscape.png", color }])
  const point = rectCenter(await fitImage(page, color))
  await page.touchscreen.tap(point.x, point.y)
  await page.getByRole("button", { name: "상세", exact: true }).tap()
  const panel = detailPanel(page, true)
  const heading = panel.getByRole("heading", { name: "라벨", exact: true })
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

test("모바일 키보드가 독립 메모 커서를 가릴 때만 시점을 옮기고 닫으면 복귀한다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "memo.png", color }])
  await panWithTouch(context, page, 320, 200, { x: 0, y: 200 })
  const memo = await addAndOpenCanvasMemo(page, true)
  const before = await imageBounds(page, color)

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
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const current = await memo.boundingBox()
    if (current && current.y < openBox.y) break
    await paintedFrame(page)
  }
  const revealed = await memo.boundingBox()
  assert.ok(revealed && revealed.y < openBox.y)
  assert.deepEqual({ ...revealed, y: openBox.y }, openBox)
  const moved = await imageBounds(page, color)
  assert.equal(moved.x, before.x)
  assert.equal(moved.width, before.width)
  assert.ok(Math.abs((moved.y - before.y) - (revealed.y - openBox.y)) <= 1)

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
  const page = target.page()
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const box = await target.boundingBox()
    const exposed = box && await target.evaluate((element, rect) => {
      const viewport = window.visualViewport
      if (!viewport) return false
      if (rect.y < viewport.offsetTop - 1 || rect.y + rect.height > viewport.offsetTop + viewport.height + 1) return false
      if (rect.x < viewport.offsetLeft - 1 || rect.x + rect.width > viewport.offsetLeft + viewport.width + 1) return false
      const x = rect.x + rect.width / 2
      return [rect.y + 2, rect.y + rect.height - 2].every((y) => {
        const hit = document.elementFromPoint(x, y)
        return Boolean(hit && element.contains(hit))
      })
    }, box)
    if (exposed) return
    await paintedFrame(page)
  }
  throw new Error("Target was not exposed inside visual viewport")
}

test("모바일 이미지 상세에서 화면 키보드가 치수를 가리지 않고 편집값을 유지한다", async ({ openContext }) => {
  const viewport = { width: 390, height: 844 }
  const keyboardHeight = 312
  const { page } = await openEditor(openContext, viewport, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "mobile.png", color }])
  const point = rectCenter(await fitImage(page, color))
  await page.touchscreen.tap(point.x, point.y)
  const trigger = page.getByRole("button", { name: "상세", exact: true })
  await trigger.tap()
  const panel = detailPanel(page, true)
  const heading = panel.getByRole("heading", { name: "라벨", exact: true })
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  const height = panel.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })
  const keepRatio = panel.getByRole("checkbox", { name: "비율 유지", exact: true })
  const close = panel.getByRole("button", { name: "상세 닫기", exact: true })
  const focus = page.locator(":focus")
  await heading.waitFor({ timeout: 2000 })
  await stableTouchPoint(close)
  if (await keepRatio.isChecked()) await keepRatio.tap()
  await width.tap()
  await width.and(focus).waitFor()
  const nextWidth = Number(await width.inputValue()) - 20
  await width.fill(String(nextWidth))
  const widthFrame = panel.getByRole("group").filter({
    has: page.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true }),
  })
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
    await expandInspectorFrom(heading, panel)

    await setVisualViewportHeight(page, viewport.height - keyboardHeight)
    await width.focus()
    await page.keyboard.press("Tab")
    await height.and(focus).waitFor()
    const heightFrame = panel.getByRole("group").filter({
      has: page.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true }),
    })
    await expectFullyExposed(heightFrame)
    assert.equal(await width.inputValue(), String(nextWidth))
    const nextHeight = Number(await height.inputValue()) - 10
    await height.fill(String(nextHeight))
    await height.press("Enter")
    await waitForInputValue(height, String(nextHeight))
    await setVisualViewportHeight(page, null)
    assert.equal(await panel.isVisible(), true)
    assert.deepEqual(await page.evaluate(() => [scrollX, scrollY]), originalScroll)

    await panel.getByRole("button", { name: "상세 닫기", exact: true }).tap()
    await panel.waitFor({ state: "hidden" })
    await page.reload()
    const restored = rectCenter(await fitImage(page, color))
    await page.touchscreen.tap(restored.x, restored.y)
    await trigger.tap()
    await waitForInputValue(width, String(nextWidth))
    await waitForInputValue(height, String(nextHeight))
  } finally {
    await setVisualViewportHeight(page, null)
  }
})

test("높이가 짧은 모바일 이미지 상세에서 Tab으로 높이 입력에 도달해 편집한다", async ({ openContext }) => {
  const viewport = { width: 320, height: 280 }
  const { page } = await openEditor(openContext, viewport, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "mobile.png", color }])
  const point = rectCenter(await fitImage(page, color))
  await page.touchscreen.tap(point.x, point.y)
  await page.getByRole("button", { name: "상세", exact: true }).tap()

  const panel = detailPanel(page, true)
  const close = panel.getByRole("button", { name: "상세 닫기", exact: true })
  const height = panel.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })
  await close.and(page.locator(":focus")).waitFor()
  for (let step = 0; step < 10 && !await height.and(page.locator(":focus")).isVisible(); step++) {
    await page.keyboard.press("Tab")
  }
  await height.and(page.locator(":focus")).waitFor()
  const heightFrame = panel.getByRole("group").filter({
    has: page.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true }),
  })
  await expectFullyExposed(heightFrame)
  const [panelBox, closeBox, fieldBox] = await Promise.all([panel.boundingBox(), close.boundingBox(), height.boundingBox()])
  assert.ok(panelBox && closeBox && fieldBox)
  assert.ok(fieldBox.y >= closeBox.y + closeBox.height, "이미지 높이 입력란은 닫기 버튼보다 아래에 표시된다")
  assert.ok(fieldBox.y + fieldBox.height <= panelBox.y + panelBox.height, "이미지 높이 입력란 전체가 패널 안에 표시된다")
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight), 0)

  await height.tap()
  const next = Number(await height.inputValue()) - 10
  await height.fill(String(next))
  await height.press("Enter")
  await waitForInputValue(height, String(next))
  assert.equal(await close.isVisible(), true)
  await close.tap()
  await panel.waitFor({ state: "hidden" })
})

for (const { viewport, touch } of [
  { viewport: { width: 1440, height: 460 }, touch: false },
  { viewport: { width: 320, height: 480 }, touch: true },
]) {
  test(`${viewport.width}px 상세 패널에서 메모 배경색 선택기를 화면 안에 열고 Escape로 닫는다`, async ({ openContext }) => {
    const { page } = await openEditor(openContext, viewport, touch)
    const addMemo = page.getByRole("button", { name: "메모 추가", exact: true })
    if (touch) {
      await addMemo.tap()
      await page.getByRole("button", { name: "상세", exact: true }).tap()
    } else {
      await addMemo.click()
      await page.getByRole("toolbar", { name: "메모 도구", exact: true }).getByRole("button", { name: "상세", exact: true }).click()
    }
    const panel = detailPanel(page, touch, "메모 상세")
    await panel.waitFor({ state: "visible" })
    if (touch) {
      await expandInspectorFrom(panel.getByRole("heading", { name: "메모", exact: true }), panel)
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
      assert.ok(pickerBox.y >= panelBox.y && pickerBox.y + pickerBox.height <= panelBox.y + panelBox.height)
      const code = picker.getByRole("textbox", { name: "HEX", exact: true })
      await code.tap()
      await fillHexColor(code, "#2A6BCD")
      await picker.getByRole("button", { name: "뒤로", exact: true }).tap()
      await trigger.getByText("#2A6BCD", { exact: true }).waitFor()
      await trigger.and(page.locator(":focus")).waitFor()
      await trigger.tap()
      await picker.waitFor({ state: "visible" })
      assert.equal(await code.inputValue(), "#2A6BCD")
    }
    await page.keyboard.press("Escape")
    await picker.waitFor({ state: "hidden" })
    assert.equal(await panel.isVisible(), true)
    await trigger.and(page.locator(":focus")).waitFor()
  })
}

test("불투명도와 독립 메모 배경색을 바꾸면 캔버스에 즉시 표시하고 다시 열어도 유지한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "appearance.png", color }])
  await page.getByRole("button", { name: "메모 추가", exact: true }).click()
  const memoTray = page.getByRole("toolbar", { name: "메모 도구", exact: true })
  await memoTray.getByRole("button", { name: "상세", exact: true }).click()
  const memoPanel = detailPanel(page, false, "메모 상세")
  const trigger = memoPanel.getByRole("button", { name: "메모 배경색", exact: true })
  await setColorHex(page, trigger, "메모 배경색", "#2A6BCD")
  await trigger.getByText(/#2A6BCD/i).waitFor()
  await memoPanel.getByRole("button", { name: "상세 닫기", exact: true }).click()

  const bounds = await fitImage(page, color)
  const imagePoint = rectCenter(bounds)
  await page.mouse.dblclick(imagePoint.x, imagePoint.y)
  const imagePanel = detailPanel(page, false, "이미지 상세")
  const opacity = imagePanel.getByRole("spinbutton", { name: "불투명도 (%)", exact: true })
  assert.equal(await opacity.inputValue(), "100")
  await opacity.fill("50")
  await opacity.press("Enter")
  assert.equal(await opacity.inputValue(), "50")
  await imagePanel.getByRole("button", { name: "상세 닫기", exact: true }).click()

  const noteBounds = await imageBounds(page, [42, 107, 205])
  const notePoint = rectCenter(noteBounds)
  await expect.poll(async () => {
    const [imagePixel, notePixel] = await Promise.all([
      readCanvasPixelAt(page, imagePoint),
      readCanvasPixelAt(page, notePoint),
    ])
    const imageMatches = Math.abs(imagePixel[0] - 220) <= 2 &&
      Math.abs(imagePixel[1] - 30) <= 2 &&
      Math.abs(imagePixel[2] - 40) <= 2 &&
      imagePixel[3] >= 120 &&
      imagePixel[3] <= 136
    const noteMatches = notePixel[0] === 42 &&
      notePixel[1] === 107 &&
      notePixel[2] === 205 &&
      notePixel[3] === 255
    return imageMatches && noteMatches
  }, { timeout: 5000 }).toBe(true)

  await page.reload()
  const restoredBounds = await fitImage(page, color, 2)
  const restoredPoint = rectCenter(restoredBounds)
  await page.mouse.dblclick(restoredPoint.x, restoredPoint.y)
  await imagePanel.waitFor({ state: "visible" })
  assert.equal(await imagePanel.getByRole("spinbutton", { name: "불투명도 (%)", exact: true }).inputValue(), "50")
  const restoredNote = await imageBounds(page, [42, 107, 205])
  const restoredNotePoint = rectCenter(restoredNote)
  await page.mouse.click(restoredNotePoint.x, restoredNotePoint.y)
  await memoPanel.waitFor({ state: "visible" })
  assert.match((await memoPanel.getByRole("button", { name: "메모 배경색", exact: true }).textContent()) ?? "", /#2A6BCD/i)
})

type SavedObjects = {
  assets: { id: string; name: string }[]
  placements: {
    id: string
    assetId: string
    name: string
    label?: string
    border?: Placement["border"]
    groupId?: string
    zIndex: number
    x: number
    y: number
    width: number
    height: number
  }[]
  groups: { id: string; order: number; label?: string; border?: ImageGroup["border"]; zIndex: number }[]
  memos: { id: string; x?: number; y?: number; width: number; height: number }[]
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
      const transaction = database.transaction(["assets", "placements", "groups", "memos", "memoUpdates"])
      const all = <T>(store: string) => new Promise<T[]>((resolve, reject) => {
        const request: IDBRequest<T[]> = transaction.objectStore(store).getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      const [assets, placements, groups, memos, memoUpdates] = await Promise.all([
        all<Asset>("assets"),
        all<Placement>("placements"),
        all<ImageGroup>("groups"),
        all<Memo>("memos"),
        all<MemoUpdate>("memoUpdates"),
      ])
      const projectPlacements = placements.filter((placement) => placement.projectId === id)
      const projectGroups = groups.filter((group) => group.projectId === id)
      const projectMemos = memos.filter((memo) => memo.projectId === id)
      const names = new Map(assets.filter((asset) => asset.projectId === id).map((asset) => [asset.id, asset.name ?? ""]))
      return {
        assets: assets.filter((asset) => asset.projectId === id).map((asset) => ({ id: asset.id, name: asset.name ?? "" })),
        placements: projectPlacements.map((placement) => ({
          id: placement.id,
          assetId: placement.assetId,
          name: names.get(placement.assetId) ?? "",
          label: placement.label,
          border: placement.border,
          groupId: placement.groupId,
          zIndex: placement.zIndex,
          x: placement.x,
          y: placement.y,
          width: placement.width,
          height: placement.height,
        })),
        groups: projectGroups.map((group) => ({
          id: group.id,
          order: group.order,
          label: group.label,
          border: group.border,
          zIndex: group.zIndex,
        })),
        memos: projectMemos.map((memo) => ({
          id: memo.id,
          x: memo.x,
          y: memo.y,
          width: memo.width,
          height: memo.height,
        })),
        memoUpdates: memoUpdates.map((update) => ({ memoId: update.memoId })),
      }
    } finally {
      database.close()
    }
  }, projectId)
}

async function twoImagesWithDetachedMemo(page: Page, mobile = false) {
  const first: Image = { name: "first.png", color: [220, 30, 40] }
  const second: Image = { name: "second.png", color: [23, 129, 160] }
  await upload(page, [first])
  await imageBounds(page, first.color)
  const memo = await addAndOpenCanvasMemo(page, mobile)
  await memo.fill("독립 메모 내용")
  await memo.press("Escape")
  await waitForMemoSave(page)
  if (mobile) {
    await clearMobileSelectionIfVisible(page)
  }
  await upload(page, [second])
  await imageBounds(page, second.color)
  const saved = await savedObjects(page)
  assert.deepEqual(saved.placements.map(({ name }) => name).sort(), [first.name, second.name].sort())
  const firstPlacement = saved.placements.find(({ name }) => name === first.name)
  assert.ok(firstPlacement)
  assert.equal(saved.memos.length, 1)
  const detachedMemo = saved.memos[0]
  assert.ok(saved.memoUpdates.some(({ memoId }) => memoId === detachedMemo.id))
  return { first, second, firstPlacement, detachedMemo }
}

async function selectFirstImage(page: Page, image: Image) {
  await fitImage(page, image.color)
  const firstPixel = await findFirstColorPoint(page, image.color)
  await page.mouse.dblclick(firstPixel.x + 4, firstPixel.y + 4)
  await detailPanel(page, false).waitFor({ state: "visible" })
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
    await page.getByRole("toolbar", { name: "이미지 도구", exact: true }).waitFor({ state: "visible" })
    assert.deepEqual((await savedObjects(page)).placements.map(({ name }) => name), [valid.name])

    await page.getByRole("link", { name: "프로젝트 목록", exact: true }).click()
    await page.getByRole("list", { name: "프로젝트 목록" })
      .getByRole("link", { name: "제목 없는 프로젝트", exact: true }).click()
    await page.waitForURL("**/projects/*")
    const bounds = await imageBounds(page, color)
    const boundsCenter = rectCenter(bounds)
    await page.mouse.click(boundsCenter.x, boundsCenter.y)
    await page.getByRole("toolbar", { name: "이미지 도구", exact: true }).waitFor({ state: "visible" })
    assert.deepEqual((await savedObjects(page)).placements.map(({ name }) => name), [valid.name])
  })
}

async function expectFirstImageDeleted(page: Page, first: Image, firstId: string, memoId: string, second: Image) {
  const saved = await savedObjects(page)
  assert.deepEqual(saved.placements.map(({ name }) => name), [second.name])
  assert.equal(saved.placements.some(({ id }) => id === firstId), false)
  assert.deepEqual(saved.assets.map(({ name }) => name), [second.name])
  assert.equal(saved.memos.some(({ id }) => id === memoId), true)
  assert.equal(saved.memoUpdates.some(({ memoId: id }) => id === memoId), true)
  await imageBounds(page, second.color)
  await expect.poll(() => hasCanvasColor(page, first.color, { tolerance: 0, minAlpha: 1 }), { timeout: 5000 }).toBe(false)
}

async function expectSecondImageDeleted(page: Page, first: Image, second: Image, memoId: string) {
  const saved = await savedObjects(page)
  assert.deepEqual(saved.placements.map(({ name }) => name), [first.name])
  assert.deepEqual(saved.assets.map(({ name }) => name), [first.name])
  assert.equal(saved.memos.some(({ id }) => id === memoId), true)
  assert.equal(saved.memoUpdates.some(({ memoId: id }) => id === memoId), true)
  await imageBounds(page, first.color)
  await paintedFrame(page)
  await expect.poll(() => hasCanvasColor(page, second.color, { tolerance: 0, minAlpha: 1 }), { timeout: 5000 }).toBe(false)
}

for (const input of ["버튼", "Delete"] as const) {
  test(`데스크톱에서 ${input === "버튼" ? "상세 버튼으로" : "Delete 키로"} 선택한 이미지를 삭제하고 다른 이미지와 독립 메모를 유지한다`, async ({ openContext }) => {
    const { page } = await openEditor(openContext, { width: 1440, height: 900 })
    const { first, second, firstPlacement, detachedMemo } = await twoImagesWithDetachedMemo(page)
    await selectFirstImage(page, first)
    const panel = detailPanel(page, false)
    if (input === "버튼") {
      await panel.getByRole("button", { name: "객체 삭제", exact: true }).click()
    } else {
      await page.getByLabel("캔버스 작업 영역", { exact: true }).focus()
      await page.keyboard.press("Delete")
    }
    await panel.waitFor({ state: "hidden" })
    await page.getByLabel("캔버스 작업 영역", { exact: true }).and(page.locator(":focus")).waitFor()
    await expectFirstImageDeleted(page, first, firstPlacement.id, detachedMemo.id, second)
    await page.reload()
    await expectFirstImageDeleted(page, first, firstPlacement.id, detachedMemo.id, second)
  })
}

test("모바일 상세에서 선택된 객체를 삭제하면 작업면으로 초점이 복귀한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const { first, second, detachedMemo } = await twoImagesWithDetachedMemo(page, true)
  const panel = detailPanel(page, true)
  if (!await panel.isVisible()) await page.getByRole("button", { name: "상세", exact: true }).tap()
  await panel.waitFor({ state: "visible" })
  await expandInspectorFrom(panel.getByRole("heading", { name: "라벨", exact: true }), panel)
  const remove = panel.getByRole("button", { name: "객체 삭제", exact: true })
  await remove.scrollIntoViewIfNeeded()
  await remove.tap()
  await panel.waitFor({ state: "hidden" })
  await page.getByLabel("캔버스 작업 영역", { exact: true }).and(page.locator(":focus")).waitFor()
  await expectSecondImageDeleted(page, first, second, detachedMemo.id)
  await page.reload()
  await expectSecondImageDeleted(page, first, second, detachedMemo.id)
})

test("선택이 없거나 제목과 메모를 편집할 때 Delete는 객체를 삭제하지 않는다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const { first, second } = await twoImagesWithDetachedMemo(page)
  const before = await savedObjects(page)
  const bounds = await imageBounds(page, first.color)
  await page.mouse.click(bounds.x - 16, bounds.y)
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

  const memo = await openExistingCanvasMemo(page)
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

test("배치 삭제 트랜잭션이 중단되면 이미지와 독립 메모를 보존하고 다시 삭제할 수 있다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, { width: 1440, height: 900 })
  const { first, second, firstPlacement, detachedMemo } = await twoImagesWithDetachedMemo(page)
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
  const panel = detailPanel(page, false)
  const remove = panel.getByRole("button", { name: "객체 삭제", exact: true })
  try {
    await remove.click()
    await page.getByRole("alert").filter({ hasText: /삭제/ }).waitFor()
    assert.equal((await interrupted.jsonValue()).interrupted, true)
    const saved = await savedObjects(page)
    assert.deepEqual(saved.placements.map(({ name }) => name).sort(), [first.name, second.name].sort())
    assert.ok(saved.memos.some(({ id }) => id === detachedMemo.id))
    assert.ok(saved.memoUpdates.some(({ memoId }) => memoId === detachedMemo.id))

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
    await expectFirstImageDeleted(observer, first, firstPlacement.id, detachedMemo.id, second)
  } finally {
    await interrupted.dispose()
  }
})

test("데스크톱 이미지 상세 최상단 머리글에 28px 썸네일과 삭제 및 닫기 버튼을 표시하고 본문 중복 삭제 버튼 없이 동작한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "header-thumb.png", color }])
  const bounds = await fitImage(page, color)
  const point = rectCenter(bounds)
  await page.mouse.click(point.x, point.y)

  const tray = page.getByRole("toolbar", { name: "이미지 도구", exact: true })
  await tray.waitFor({ state: "visible" })
  await tray.getByRole("button", { name: "상세", exact: true }).click()

  const panel = detailPanel(page, false)
  await panel.waitFor({ state: "visible" })
  const body = panel.getByRole("region", { name: "이미지 상세", exact: true })
  const thumbnail = panel.getByRole("img", { name: "선택한 이미지", exact: true })
  const deleteButton = panel.getByRole("button", { name: "객체 삭제", exact: true })
  const closeButton = panel.getByRole("button", { name: "상세 닫기", exact: true })

  await thumbnail.waitFor({ state: "visible" })
  await deleteButton.waitFor({ state: "visible" })
  await closeButton.waitFor({ state: "visible" })

  assert.equal(await panel.getByText("header-thumb.png", { exact: true }).count(), 0)
  assert.equal(await deleteButton.count(), 1)
  assert.equal(await body.getByRole("button", { name: "객체 삭제", exact: true }).count(), 0)

  const [thumbBox, deleteBox, closeBox, bodyBox] = await Promise.all([
    thumbnail.boundingBox(),
    deleteButton.boundingBox(),
    closeButton.boundingBox(),
    body.boundingBox(),
  ])
  assert.ok(thumbBox)
  assert.ok(deleteBox)
  assert.ok(closeBox)
  assert.ok(bodyBox)

  assert.ok(Math.abs(thumbBox.width - 28) <= 1)
  assert.ok(Math.abs(thumbBox.height - 28) <= 1)
  assert.ok(thumbBox.x < deleteBox.x)
  assert.ok(deleteBox.x < closeBox.x)
  assert.ok((thumbBox.y + thumbBox.height) <= (bodyBox.y + 1))
  assert.ok((deleteBox.y + deleteBox.height) <= (bodyBox.y + 1))
  assert.ok((closeBox.y + closeBox.height) <= (bodyBox.y + 1))

  const qualitySection = body.getByRole("region", { name: "품질", exact: true })
  assert.equal(await qualitySection.getByRole("slider").count(), 0)
  await qualitySection.getByRole("spinbutton", { name: "불투명도 (%)", exact: true }).waitFor({ state: "visible" })
  await qualitySection.getByRole("spinbutton", { name: /JPG 품질/ }).waitFor({ state: "visible" })

  await closeButton.click()
  await panel.waitFor({ state: "hidden" })
  const trigger = dockDetailTrigger(page)
  assert.equal(await trigger.evaluate((element) => document.activeElement === element), true)

  await trigger.click()
  await panel.waitFor({ state: "visible" })
  await panel.getByRole("button", { name: "객체 삭제", exact: true }).click()
  await panel.waitFor({ state: "hidden" })
  await page.getByLabel("캔버스 작업 영역", { exact: true }).and(page.locator(":focus")).waitFor()
  assert.deepEqual((await savedObjects(page)).placements, [])
})

test("모바일 세로 시트는 상단 클리핑과 과다 공백 없이 썸네일과 닫기를 표시하고 펼친 상태에서 스크롤과 하단 객체 삭제가 동작한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 390, height: 844 }, true)
  const color: Color = [145, 65, 185]
  await upload(page, [{ name: "portrait-mobile.png", color }])
  const point = rectCenter(await fitImage(page, color))
  await page.touchscreen.tap(point.x, point.y)
  await page.getByRole("button", { name: "상세", exact: true }).tap()

  const surface = page.getByRole("region", { name: "하단 시트", exact: true })
  const panel = detailPanel(page, true)
  const body = panel.getByRole("region", { name: "이미지 상세", exact: true })
  const thumbnail = panel.getByRole("img", { name: "선택한 이미지", exact: true })
  const closeButton = panel.getByRole("button", { name: "상세 닫기", exact: true })

  await panel.waitFor({ state: "visible" })
  await thumbnail.waitFor({ state: "visible" })
  await closeButton.waitFor({ state: "visible" })
  await waitForStableBox(closeButton)
  await waitForStableBox(thumbnail)

  assert.equal(await panel.getByText("portrait-mobile.png", { exact: true }).count(), 0)

  const [surfaceBox, thumbBox, closeBox] = await Promise.all([
    surface.boundingBox(),
    thumbnail.boundingBox(),
    closeButton.boundingBox(),
  ])
  assert.ok(surfaceBox)
  assert.ok(thumbBox)
  assert.ok(closeBox)

  assert.ok(Math.abs(thumbBox.width - 28) <= 1)
  assert.ok(Math.abs(thumbBox.height - 28) <= 1)

  const thumbTopGap = thumbBox.y - surfaceBox.y
  const closeTopGap = closeBox.y - surfaceBox.y
  assert.ok(thumbTopGap >= 0)
  assert.ok(thumbTopGap < 61)
  assert.ok(closeTopGap >= 0)
  assert.ok(closeTopGap < 61)

  await expandInspectorFrom(closeButton, panel)
  const expandedScroll = await body.evaluate((element) => {
    const overflowY = getComputedStyle(element).overflowY
    element.scrollTop = element.scrollHeight
    return { overflowY, scrollHeight: element.scrollHeight, clientHeight: element.clientHeight }
  })
  assert.notEqual(expandedScroll.overflowY, "hidden")

  assert.equal(await panel.getByRole("button", { name: "객체 삭제", exact: true }).count(), 1)
  const deleteButton = body.getByRole("button", { name: "객체 삭제", exact: true })
  await deleteButton.scrollIntoViewIfNeeded()
  await expectFullyExposed(deleteButton)
  await deleteButton.tap()
  await panel.waitFor({ state: "hidden" })
  await page.getByLabel("캔버스 작업 영역", { exact: true }).and(page.locator(":focus")).waitFor()
  assert.deepEqual((await savedObjects(page)).placements, [])
})

test("데스크톱에서 우측 이미지의 트레이가 열린 상세 패널을 회피하고 휠 줌과 속성 수정 후에도 보정 위치를 유지하며 닫히면 복귀한다", async ({ openContext }) => {
  const viewport = { width: 1440, height: 900 }
  const { page } = await openEditor(openContext, viewport)
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "right-tray.png", color }], { width: 140, height: 120 })
  const initialBounds = await fitImage(page, color)
  const initialCenter = rectCenter(initialBounds)
  const targetCenterX = viewport.width - 370

  await page.mouse.move(initialCenter.x, initialCenter.y)
  await page.mouse.down()
  await page.mouse.move(targetCenterX, initialCenter.y, { steps: 10 })
  await page.mouse.up()
  await paintedFrame(page)

  const movedBounds = await imageBounds(page, color)
  const movedCenter = rectCenter(movedBounds)
  assert.ok(movedCenter.x > initialCenter.x)

  const tray = page.getByRole("toolbar", { name: "이미지 도구", exact: true })
  const beforeOpenTray = await waitForStableBox(tray)

  await tray.getByRole("button", { name: "상세", exact: true }).click()
  const panel = detailPanel(page, false, "이미지 상세")
  await panel.waitFor({ state: "visible" })
  const panelBox = await waitForStableBox(panel)
  await paintedFrame(page)

  const openTrayBox = await waitForStableBox(tray)
  assert.ok(openTrayBox.x >= 0)
  assert.ok((openTrayBox.x + openTrayBox.width) <= panelBox.x)
  assert.ok(openTrayBox.y >= 0)
  assert.ok((openTrayBox.y + openTrayBox.height) <= viewport.height)
  assert.ok(openTrayBox.x < beforeOpenTray.x)

  const zoomOutput = page.getByLabel("확대율", { exact: true })
  const zoomBefore = (await zoomOutput.textContent()) ?? "100%"
  await page.mouse.move(panelBox.x - 80, movedCenter.y)
  await page.mouse.wheel(0, -120)
  await expect(zoomOutput).not.toHaveText(zoomBefore)
  await paintedFrame(page)

  const zoomedTrayBox = await waitForStableBox(tray)
  assert.ok(zoomedTrayBox.x >= 0)
  assert.ok((zoomedTrayBox.x + zoomedTrayBox.width) <= panelBox.x)
  assert.ok(zoomedTrayBox.y >= 0)
  assert.ok((zoomedTrayBox.y + zoomedTrayBox.height) <= viewport.height)

  const labelInput = panel.getByRole("textbox", { name: "이미지 라벨", exact: true })
  await labelInput.fill("우측 배치")
  await labelInput.press("Enter")
  await waitForInputValue(labelInput, "우측 배치")
  await paintedFrame(page)

  const afterEditTrayBox = await waitForStableBox(tray)
  assert.ok(afterEditTrayBox.x >= 0)
  assert.ok((afterEditTrayBox.x + afterEditTrayBox.width) <= panelBox.x)
  assert.ok(afterEditTrayBox.y >= 0)
  assert.ok((afterEditTrayBox.y + afterEditTrayBox.height) <= viewport.height)
  assert.ok(Math.abs(afterEditTrayBox.x - zoomedTrayBox.x) <= 2)
  assert.ok(Math.abs(afterEditTrayBox.y - zoomedTrayBox.y) <= 2)

  await panel.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await panel.waitFor({ state: "hidden" })
  await paintedFrame(page)

  const afterCloseTrayBox = await waitForStableBox(tray)
  assert.ok(afterCloseTrayBox.x > afterEditTrayBox.x)
  assert.ok((afterCloseTrayBox.x + afterCloseTrayBox.width) > panelBox.x)
  assert.ok((afterCloseTrayBox.x + afterCloseTrayBox.width) <= viewport.width)
})

test("데스크톱에서 화면 하단으로 이동한 이미지를 선택하면 트레이가 하단 도크와 이미지를 피해서 뱃지 위로 배치된다", async ({ openContext }) => {
  const viewport = { width: 1440, height: 900 }
  const { page } = await openEditor(openContext, viewport)
  const color: Color = [35, 130, 195]
  const imageHeight = 120
  await upload(page, [{ name: "bottom-tray.png", color }], { width: 160, height: imageHeight })
  const initialBounds = await fitImage(page, color)
  const initialCenter = rectCenter(initialBounds)

  const dock = page.getByRole("toolbar", { name: "캔버스 도구 모음", exact: true })
  const dockBox = await waitForStableBox(dock)
  const targetCenterY = (dockBox.y - (initialBounds.height / 2)) - 16

  await page.mouse.move(initialCenter.x, initialCenter.y)
  await page.mouse.down()
  await page.mouse.move(initialCenter.x, targetCenterY, { steps: 10 })
  await page.mouse.up()
  await paintedFrame(page)

  const movedBounds = await imageBounds(page, color)
  const movedCenter = rectCenter(movedBounds)
  const tray = page.getByRole("toolbar", { name: "이미지 도구", exact: true })

  await page.mouse.click(movedBounds.x - 40, movedBounds.y - 80)
  await tray.waitFor({ state: "hidden" })

  await page.mouse.click(movedCenter.x, movedCenter.y)
  await tray.waitFor({ state: "visible" })
  await paintedFrame(page)

  const trayBox = await waitForStableBox(tray)
  const badgeOffset = badgeGap + badgeHeight
  const renderedScale = (movedBounds.height + 2) / imageHeight
  const badgeTop = (movedBounds.y - 1) - (badgeOffset * renderedScale)
  const trayBottom = trayBox.y + trayBox.height
  const trayCenterX = trayBox.x + (trayBox.width / 2)

  assert.ok(trayBox.x >= 0)
  assert.ok((trayBox.x + trayBox.width) <= viewport.width)
  assert.ok(trayBox.y >= 0)
  assert.ok(trayBottom <= viewport.height)
  assert.ok(trayBottom <= dockBox.y)
  assert.ok(trayBottom <= movedBounds.y)
  assert.ok(trayBottom <= badgeTop)
  assert.ok(Math.abs(trayCenterX - movedCenter.x) <= 2)
})

test("한글 IME 조합 중 캔버스 빈 영역을 클릭해도 조합 글자가 유실되지 않고 저장되며 저장 실패 배너가 표시되지 않는다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const memo = await addAndOpenCanvasMemo(page)
  await memo.fill("메모 ")
  const [stageBox, memoBox] = await Promise.all([canvasBox(page), memo.boundingBox()])
  assert.ok(memoBox)

  await memo.evaluate((element: HTMLTextAreaElement) => {
    element.focus({ preventScroll: true })
    element.setSelectionRange(element.value.length, element.value.length)
    element.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }))
    element.value = `${element.value}한`
    element.setSelectionRange(element.value.length, element.value.length)
    element.dispatchEvent(new CompositionEvent("compositionupdate", { data: "한" }))
    element.value = `${element.value.slice(0, -1)}한글`
    element.setSelectionRange(element.value.length, element.value.length)
    element.dispatchEvent(new CompositionEvent("compositionupdate", { data: "한글" }))
  })

  const emptyX = (memoBox.x - 100) > (stageBox.x + 24)
    ? memoBox.x - 100
    : memoBox.x + memoBox.width + 100
  const emptyY = stageBox.y + 180
  await page.mouse.click(emptyX, emptyY)

  await memo.waitFor({ state: "hidden" })
  await waitForMemoSave(page)
  await paintedFrame(page)

  assert.equal(await page.getByRole("textbox", { name: "저장하지 못한 메모", exact: true }).count(), 0)

  await page.reload()
  const reopened = await openExistingCanvasMemo(page)
  await waitForInputValue(reopened, "메모 한글")
})

test("플로팅 트레이 버튼 포커스 상태에서 Delete로 이미지를 삭제하고 상세 라벨 입력란 포커스 상태에서 Backspace는 객체를 삭제하지 않는다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "keyboard-delete.png", color }])
  const bounds = await fitImage(page, color)
  const center = rectCenter(bounds)
  await page.mouse.click(center.x, center.y)

  const tray = page.getByRole("toolbar", { name: "이미지 도구", exact: true })
  await tray.waitFor({ state: "visible" })
  await tray.getByRole("button", { name: "상세", exact: true }).click()

  const panel = detailPanel(page, false, "이미지 상세")
  await panel.waitFor({ state: "visible" })
  const labelInput = panel.getByRole("textbox", { name: "이미지 라벨", exact: true })
  await labelInput.fill("유지라벨")
  await labelInput.focus()
  await page.keyboard.press("Backspace")

  assert.equal(await labelInput.inputValue(), "유지라")
  assert.equal((await savedObjects(page)).placements.length, 1)
  assert.equal(await hasCanvasColor(page, color, { tolerance: 0, minAlpha: 1 }), true)

  await panel.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await panel.waitFor({ state: "hidden" })
  await tray.waitFor({ state: "visible" })

  const trayDetailButton = tray.getByRole("button", { name: "상세", exact: true })
  await trayDetailButton.focus()
  assert.equal(await trayDetailButton.evaluate((element) => document.activeElement === element), true)

  await page.keyboard.press("Delete")
  await tray.waitFor({ state: "hidden" })
  await expect.poll(async () => (await savedObjects(page)).placements.length, { timeout: 5000 }).toBe(0)
  await expect.poll(() => hasCanvasColor(page, color, { tolerance: 0, minAlpha: 1 }), { timeout: 5000 }).toBe(false)
})

test("메모 입력 후 디바운스 저장 완료 전에 바로 복사하고 붙여넣으면 방금 입력한 실시간 텍스트가 새 메모에 즉시 반영된다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, { width: 1440, height: 900 })
  const memo = await addAndOpenCanvasMemo(page)
  const liveBody = "저장 전 즉시 복사 텍스트"

  await memo.fill(liveBody)
  await memo.press("Escape")
  await memo.waitFor({ state: "hidden" })

  await page.keyboard.press("ControlOrMeta+c")
  await page.keyboard.press("ControlOrMeta+v")

  await expect.poll(async () => (await savedObjects(page)).memos.length, { timeout: 5000 }).toBe(2)

  const memoTray = page.getByRole("toolbar", { name: "메모 도구", exact: true })
  await memoTray.waitFor({ state: "visible" })
  await memoTray.getByRole("button", { name: "메모 편집", exact: true }).click()

  const pastedMemo = page.getByRole("region", { name: "캔버스", exact: true }).getByRole("textbox", { name: "메모", exact: true })
  await pastedMemo.waitFor({ state: "visible" })
  await waitForInputValue(pastedMemo, liveBody)
})

const desktopTooltipViewport = { width: 1280, height: 800 }
const mobileTooltipViewport = { width: 390, height: 844 }
const tooltipCompactMaxHeight = 28
const tooltipMinGap = 4
const tooltipNoShowWaitMs = 500
const tooltipVisibilityTimeoutMs = 1500
const emptyCanvasOffsetX = 36
const emptyCanvasOffsetY = 120

type BoxRect = { x: number; y: number; width: number; height: number }

function boxEdgeGap(first: BoxRect, second: BoxRect): number {
  const firstRight = first.x + first.width
  const secondRight = second.x + second.width
  const firstBottom = first.y + first.height
  const secondBottom = second.y + second.height
  const leftGap = first.x - secondRight
  const rightGap = second.x - firstRight
  const topGap = first.y - secondBottom
  const bottomGap = second.y - firstBottom
  const horizontalGap = Math.max(leftGap, rightGap, 0)
  const verticalGap = Math.max(topGap, bottomGap, 0)
  return Math.max(horizontalGap, verticalGap)
}

async function expectHoverTooltip(page: Page, trigger: Locator, expectedText: string) {
  const tooltips = page.getByRole("tooltip")
  const expectedTooltip = tooltips.filter({ hasText: expectedText })
  await trigger.hover()
  await expect(expectedTooltip).toBeVisible({ timeout: tooltipVisibilityTimeoutMs })
  await expect(tooltips).toHaveCount(1, { timeout: tooltipVisibilityTimeoutMs })
  await expect(tooltips).toHaveText(expectedText)
  await paintedFrame(page)
  const [triggerBox, tooltipBox] = await Promise.all([
    trigger.boundingBox(),
    waitForStableBox(expectedTooltip),
  ])
  assert.ok(triggerBox)
  assert.ok(tooltipBox.height <= tooltipCompactMaxHeight)
  assert.ok(boxEdgeGap(triggerBox, tooltipBox) >= tooltipMinGap)
}

test("데스크톱 에디터에서 아이콘 버튼만 간결한 공용 호버 툴팁을 표시하고 라벨 버튼과 빈 영역 이동을 구분한다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, desktopTooltipViewport)
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "tooltip-sample.png", color }])
  const bounds = await fitImage(page, color)
  const center = rectCenter(bounds)
  await page.mouse.click(center.x, center.y)

  const tray = page.getByRole("toolbar", { name: "이미지 도구", exact: true })
  await tray.waitFor({ state: "visible" })

  const backLink = page.getByRole("link", { name: "프로젝트 목록", exact: true })
  assert.equal(await backLink.getAttribute("title"), null)
  await expectHoverTooltip(page, backLink, "프로젝트 목록")

  const stageBox = await canvasBox(page)
  const emptyPoint = {
    x: stageBox.x + emptyCanvasOffsetX,
    y: stageBox.y + emptyCanvasOffsetY,
  }
  const tooltips = page.getByRole("tooltip")
  await page.mouse.move(emptyPoint.x, emptyPoint.y)
  await expect(tooltips).toHaveCount(0, { timeout: tooltipVisibilityTimeoutMs })

  const exportButton = page.getByRole("button", { name: "이미지 내보내기", exact: true })
  assert.equal(await exportButton.isEnabled(), true)
  await exportButton.getByText("내보내기", { exact: true }).waitFor({ state: "visible" })
  await exportButton.hover()
  await page.waitForTimeout(tooltipNoShowWaitMs)
  assert.equal(await tooltips.count(), 0)

  const addMemoButton = page.getByRole("button", { name: "메모 추가", exact: true })
  await expectHoverTooltip(page, addMemoButton, "메모 추가")

  const fitViewButton = page.getByRole("button", { name: "전체 보기", exact: true })
  await expectHoverTooltip(page, fitViewButton, "전체 보기")

  const trayCopyButton = tray.getByRole("button", { name: "복사", exact: true })
  await expectHoverTooltip(page, trayCopyButton, "복사")

  const trayDetailButton = tray.getByRole("button", { name: "상세", exact: true })
  await expectHoverTooltip(page, trayDetailButton, "상세")

  await page.mouse.move(emptyPoint.x, emptyPoint.y)
  await expect(tooltips).toHaveCount(0, { timeout: tooltipVisibilityTimeoutMs })
})

test("모바일 에디터에서 아이콘 버튼을 탭해도 호버 툴팁이 표시되지 않는다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, mobileTooltipViewport, true)
  const tooltips = page.getByRole("tooltip")
  const fitViewButton = page.getByRole("button", { name: "전체 보기", exact: true })
  const addMemoButton = page.getByRole("button", { name: "메모 추가", exact: true })

  await fitViewButton.tap()
  await page.waitForTimeout(tooltipNoShowWaitMs)
  assert.equal(await tooltips.count(), 0)

  await addMemoButton.tap()
  await page.waitForTimeout(tooltipNoShowWaitMs)
  assert.equal(await tooltips.count(), 0)
})

const narrowMobileDockViewport = { width: 320, height: 568 }
const minMobileTouchTarget = 44

async function expectMobileDockFit(
  page: Page,
  viewportWidth: number,
  controls: readonly Locator[],
) {
  const dock = page.getByRole("toolbar", { name: "캔버스 도구 모음", exact: true })
  await dock.waitFor({ state: "visible" })
  const dockBox = await waitForStableBox(dock)
  const dockRight = dockBox.x + dockBox.width
  assert.ok(dockBox.x >= 0)
  assert.ok(dockRight <= viewportWidth)

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  assert.ok(overflow.scrollWidth <= overflow.clientWidth)

  for (const control of controls) {
    await control.waitFor({ state: "visible" })
    const box = await control.boundingBox()
    assert.ok(box)
    const controlRight = box.x + box.width
    assert.ok(box.width >= minMobileTouchTarget)
    assert.ok(box.height >= minMobileTouchTarget)
    assert.ok(box.x >= (dockBox.x - 1))
    assert.ok(controlRight <= (dockRight + 1))
  }
}

test("모바일 320px 화면에서 6개 맥락별 하단 도크가 전환되며 44px 터치 규격과 가로 폭을 준수한다", async ({ openContext }) => {
  const { context, page } = await openEditor(openContext, narrowMobileDockViewport, true)
  const dock = page.getByRole("toolbar", { name: "캔버스 도구 모음", exact: true })
  const dockWidth = narrowMobileDockViewport.width

  await expectMobileDockFit(page, dockWidth, [
    dock.getByRole("button", { name: "이미지 추가", exact: true }),
    dock.getByRole("button", { name: "메모 추가", exact: true }),
    dock.getByLabel("선택", { exact: true }),
    dock.getByLabel("화면 이동", { exact: true }),
    dock.getByRole("button", { name: "전체 보기", exact: true }),
  ])

  const firstColor: Color = [220, 30, 40]
  const secondColor: Color = [35, 110, 215]
  await upload(
    page,
    [
      { name: "dock-first.png", color: firstColor },
      { name: "dock-second.png", color: secondColor },
    ],
    { width: 96, height: 72 },
  )
  await imageBounds(page, firstColor)
  await imageBounds(page, secondColor)

  await expectMobileDockFit(page, dockWidth, [
    dock.getByRole("button", { name: "자르기", exact: true }),
    dock.getByRole("button", { name: "상세", exact: true }),
    dock.getByRole("button", { name: "복사", exact: true }),
    dock.getByRole("button", { name: "삭제", exact: true }),
    dock.getByRole("button", { name: "선택 해제", exact: true }),
  ])

  await dock.getByRole("button", { name: "자르기", exact: true }).tap()
  await expectMobileDockFit(page, dockWidth, [
    dock.getByRole("button", { name: "원본 크기로 되돌리기", exact: true }),
    dock.getByRole("button", { name: "자르기 취소", exact: true }),
    dock.getByRole("button", { name: "자르기 완료", exact: true }),
  ])

  await dock.getByRole("button", { name: "자르기 완료", exact: true }).tap()
  await dock.getByRole("button", { name: "자르기", exact: true }).waitFor({ state: "visible" })

  await dock.getByRole("button", { name: "선택 해제", exact: true }).tap()
  const addMemoButton = dock.getByRole("button", { name: "메모 추가", exact: true })
  await addMemoButton.waitFor({ state: "visible" })
  await addMemoButton.tap()

  await expectMobileDockFit(page, dockWidth, [
    dock.getByRole("button", { name: "메모 배경색", exact: true }),
    dock.getByRole("button", { name: "상세", exact: true }),
    dock.getByRole("button", { name: "복사", exact: true }),
    dock.getByRole("button", { name: "삭제", exact: true }),
    dock.getByRole("button", { name: "선택 해제", exact: true }),
  ])

  await dock.getByRole("button", { name: "삭제", exact: true }).tap()
  await expect.poll(async () => (await savedObjects(page)).memos.length, { timeout: 5000 }).toBe(0)
  await dock.getByRole("button", { name: "전체 보기", exact: true }).waitFor({ state: "visible" })

  await fitCanvasView(page, true)
  await paintedFrame(page)
  const firstBounds = await imageBounds(page, firstColor)
  const secondBounds = await imageBounds(page, secondColor)
  const exitMultiSelect = dock.getByRole("button", { name: "다중 선택 종료", exact: true })

  const longPressSession = await context.newCDPSession(page)
  try {
    await longPressSession.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ id: 1, x: Math.round(firstBounds.x + 12), y: Math.round(firstBounds.y + 12) }],
    })
    await exitMultiSelect.waitFor({ state: "visible" })
    await longPressSession.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    })
  } finally {
    await longPressSession.detach()
  }

  const secondCenter = rectCenter(secondBounds)
  await page.touchscreen.tap(secondCenter.x, secondCenter.y)
  const selectionCount = dock.getByLabel("선택 개수", { exact: true })
  await expect(selectionCount).toHaveText("2")
  await expectMobileDockFit(page, dockWidth, [
    dock.getByRole("button", { name: "그룹 만들기", exact: true }),
    dock.getByRole("button", { name: "복사", exact: true }),
    dock.getByRole("button", { name: "삭제", exact: true }),
    exitMultiSelect,
  ])

  await dock.getByRole("button", { name: "그룹 만들기", exact: true }).tap()
  await expectMobileDockFit(page, dockWidth, [
    dock.getByRole("button", { name: "수평 배치", exact: true }),
    dock.getByRole("button", { name: "수직 배치", exact: true }),
    dock.getByRole("button", { name: "상세", exact: true }),
    dock.getByRole("button", { name: "그룹 해제", exact: true }),
    dock.getByRole("button", { name: "복사", exact: true }),
    dock.getByRole("button", { name: "선택 해제", exact: true }),
  ])
})

test("모바일 이미지 도크에서 원탭 복사 후 플로팅 붙여넣기 도구로 라벨을 보존해 붙여넣고 비울 수 있다", async ({ openContext }) => {
  const { page } = await openEditor(openContext, mobileTooltipViewport, true)
  const color: Color = [220, 30, 40]
  await upload(page, [{ name: "mobile-copy.png", color }])
  await imageBounds(page, color)

  const dock = page.getByRole("toolbar", { name: "캔버스 도구 모음", exact: true })
  await dock.getByRole("button", { name: "상세", exact: true }).tap()
  const panel = detailPanel(page, true)
  await panel.waitFor({ state: "visible" })
  const closeButton = panel.getByRole("button", { name: "상세 닫기", exact: true })
  await stableTouchPoint(closeButton)
  const labelInput = panel.getByRole("textbox", { name: "이미지 라벨", exact: true })
  const savedLabel = "모바일 복사 라벨"
  await labelInput.fill(savedLabel)
  await labelInput.press("Enter")
  await waitForInputValue(labelInput, savedLabel)
  await closeButton.tap()
  await panel.waitFor({ state: "hidden" })

  await dock.getByRole("button", { name: "복사", exact: true }).tap()
  const pasteBar = page.getByRole("group", { name: "붙여넣기 도구", exact: true })
  await pasteBar.waitFor({ state: "visible" })
  const pasteButton = pasteBar.getByRole("button", { name: /붙여넣기/ })
  const clearClipboardButton = pasteBar.getByRole("button", { name: "복사 항목 비우기", exact: true })
  await pasteButton.waitFor({ state: "visible" })
  await clearClipboardButton.waitFor({ state: "visible" })
  await expect(pasteButton).toContainText("1")

  const copyButton = dock.getByRole("button", { name: "복사", exact: true })
  const [pasteBarBox, copyButtonBox] = await Promise.all([
    waitForStableBox(pasteBar),
    waitForStableBox(copyButton),
  ])
  assert.ok((pasteBarBox.y + pasteBarBox.height) <= copyButtonBox.y)

  await page.waitForTimeout(tooltipNoShowWaitMs)
  assert.equal(await page.getByRole("tooltip").count(), 0)

  await pasteButton.tap()
  await expect.poll(async () => (await savedObjects(page)).placements.length, { timeout: 5000 }).toBe(2)

  const archive = await saveArchiveZip(page, { compact: true })
  const manifest = await readZipManifest<{ placements: { label?: string }[] }>(archive.bytes)
  assert.equal(manifest.placements.length, 2)
  assert.deepEqual(manifest.placements.map((item) => item.label), [savedLabel, savedLabel])

  await clearClipboardButton.tap()
  await pasteBar.waitFor({ state: "hidden" })
})
