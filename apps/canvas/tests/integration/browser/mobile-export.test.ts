import assert from "node:assert/strict"
import { stat } from "node:fs/promises"
import { setTimeout } from "node:timers/promises"
import { BlobReader, BlobWriter, TextReader, ZipWriter } from "@zip.js/zip.js"
import type { Download, Locator, Page } from "@playwright/test"
import {
  findCanvasColorBounds,
  findCanvasColorCenter,
  rectCenter,
  type CanvasBox,
} from "../../support/playwright/canvas-probe.ts"
import { readDownloadBytes } from "../../support/playwright/downloads.ts"
import { expect, test, type OpenContext } from "../../support/playwright/fixtures.ts"
import { createSolidPngBuffer } from "../../support/playwright/image-assets.ts"
import { paintedFrame } from "../../support/playwright/timing.ts"

async function openEditor(openContext: OpenContext, viewport: { width: number; height: number }, title?: string, transparent = false) {
  const context = await openContext({
    viewport, hasTouch: true, deviceScaleFactor: 1, reducedMotion: "reduce",
  })

  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  await page.goto("/")
  if (title) {
    const image = await imageBytes(page)
    const writer = new ZipWriter(new BlobWriter("application/zip"))
    await writer.add("manifest.json", new TextReader(JSON.stringify({
      format: "nwlee.canvas",
      version: 2,
      title,
      assets: [{ id: "asset", name: "reference.png", mimeType: "image/png", originalWidth: 160, originalHeight: 100 }],
      placements: [{ id: "placement", assetId: "asset", x: 24, y: 24, width: 160, height: 100,
        keepRatio: true, zIndex: 0, quality: 100 }],
      memos: [],
    })))
    await writer.add("originals/0", new BlobReader(new Blob([new Uint8Array(image)], { type: "image/png" })), { level: 0 })
    const archive = await writer.close()
    const chooser = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).tap()
    await (await chooser).setFiles({ name: "reference.zip", mimeType: "application/zip",
      buffer: Buffer.from(await archive.arrayBuffer()) })
    const importDialog = page.getByRole("dialog", { name: "프로젝트 불러오기" })
    const confirm = importDialog.getByRole("button", { name: "불러오기", exact: true }).and(page.locator(":enabled"))
    await tapVisible(confirm)
    await page.waitForURL("**/projects/*")
    await imageBounds(page)
    return page
  }
  await page.getByRole("button", { name: "새 프로젝트", exact: true }).tap()
  await page.waitForURL("**/projects/*")
  await upload(page, transparent)
  return page
}

async function imageBytes(page: Page, transparent = false) {
  if (!transparent) {
    return createSolidPngBuffer(page, { width: 160, height: 100 }, [220, 30, 40])
  }
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 160
    canvas.height = 100
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    context.fillStyle = "rgb(220, 30, 40)"
    context.fillRect(0, 0, canvas.width / 2, canvas.height)
    return canvas.toDataURL("image/png").split(",")[1]
  })
  return Buffer.from(data, "base64")
}

async function clearMobileSelectionIfVisible(page: Page) {
  const clearButton = page.getByRole("button", { name: "선택 해제", exact: true })
  if (await clearButton.isVisible()) {
    await clearButton.tap()
  }
}

async function upload(page: Page, transparent = false) {
  const image = await imageBytes(page, transparent)
  await clearMobileSelectionIfVisible(page)
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "이미지 추가", exact: true }).tap()
  await (await chooser).setFiles({ name: "reference.png", mimeType: "image/png", buffer: image })
  await imageBounds(page)
}

async function openSheet(page: Page) {
  const trigger = page.getByRole("button", { name: "이미지 내보내기", exact: true })
  const address = page.url()
  await trigger.tap()
  const sheet = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await sheet.waitFor({ state: "visible" })
  await touchPoint(sheetHeading(sheet))
  assert.equal(page.url(), address)
  await page.waitForFunction((element) => element.contains(document.activeElement), await sheet.elementHandle())
  return { sheet, trigger, address }
}

async function swipe(page: Page, start: { x: number; y: number }, end: { x: number; y: number },
  release: "touchEnd" | "touchCancel" = "touchEnd", beforeRelease?: () => Promise<void>) {
  const session = await page.context().newCDPSession(page)
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] })
    const steps = 12
    for (let step = 1; step <= steps; step++) {
      const fraction = step / steps
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{
        x: start.x + (end.x - start.x) * fraction,
        y: start.y + (end.y - start.y) * fraction,
      }] })
      await paintedFrame(page, 1)
    }
    try {
      await beforeRelease?.()
    } finally {
      await session.send("Input.dispatchTouchEvent", { type: release, touchPoints: [] })
    }
  } finally {
    await session.detach()
  }
}

async function touchPoint(target: Locator) {
  const element = await target.elementHandle()
  await element.waitForElementState("stable")
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const box = await target.boundingBox()
    if (box) {
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      const hit = await target.evaluate((node, point) => node.contains(document.elementFromPoint(point.x, point.y)), { x, y })
      if (hit) return { x, y }
    }
    await paintedFrame(target.page(), 1)
  }
  throw new Error("Target is not reachable at its center")
}

async function tapVisible(target: Locator) {
  const { x, y } = await touchPoint(target)
  await target.page().touchscreen.tap(x, y)
}

function sheetHeading(sheet: Locator) {
  return sheet.getByRole("heading", { name: "이미지 내보내기", exact: true })
}

async function waitForHeadingY(heading: Locator, expectedY: number) {
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const box = await heading.boundingBox()
    if (box && Math.abs(box.y + box.height / 2 - expectedY) <= 1) return
    await paintedFrame(heading.page(), 1)
  }
  throw new Error(`Heading did not settle near y=${expectedY}`)
}

async function previewImagePosition(image: Locator, preview: Locator) {
  const [imageBox, previewBox] = await Promise.all([image.boundingBox(), preview.boundingBox()])
  assert.ok(imageBox && previewBox)
  return { x: imageBox.x - previewBox.x, y: imageBox.y - previewBox.y, width: imageBox.width, height: imageBox.height }
}

async function swipeToExpand(heading: Locator, from = heading) {
  const page = heading.page()
  const start = await touchPoint(from)
  const before = await touchPoint(heading)
  await swipe(page, start, { x: start.x, y: Math.max(2, start.y * 0.08) })
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const box = await heading.boundingBox()
    if (box && box.y + box.height / 2 < before.y - 16) break
    await paintedFrame(page, 1)
  }
  const title = await heading.elementHandle()
  await title.waitForElementState("stable")
}

async function expandSheet(sheet: Locator, from = sheetHeading(sheet)) {
  const reset = sheet.getByRole("button", { name: "미리보기 초기화", exact: true })
  if (await reset.isEnabled()) return
  await swipeToExpand(sheetHeading(sheet), from)
  await sheet.page().waitForFunction((element) => !element.matches(":disabled,[aria-disabled='true']"),
    await reset.elementHandle())
  await (await sheetHeading(sheet).elementHandle()).waitForElementState("stable")
}

async function scrollSettings(body: Locator, key: "Home" | "End") {
  const sample = await body.evaluateHandle((element, edge) => ({ element, key: edge, stableFrames: 0 }), key)
  try {
    await body.page().waitForFunction((state) => {
      const { element, key } = state
      const target = key === "Home" ? 0 : element.scrollHeight - element.clientHeight
      if (Math.abs(target - element.scrollTop) <= 1) return ++state.stableFrames >= 3
      state.stableFrames = 0
      element.scrollTop = target
      return false
    }, sample)
  } finally {
    await sample.dispose()
  }
}

async function saveControl(sheet: Locator) {
  const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
  await scrollSettings(body, "End")
  return sheet.getByRole("button", { name: "이미지 저장", exact: true })
}

async function readDownload(download: Download) {
  return { name: download.suggestedFilename(), bytes: await readDownloadBytes(download) }
}

async function downloadImage(page: Page) {
  const sheet = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const save = (await saveControl(sheet)).and(page.locator(":enabled"))
  const [download] = await Promise.all([page.waitForEvent("download"), tapVisible(save)])
  return readDownload(download)
}

const saveStarted = "이미지 저장을 시작합니다."

function canvasToast(page: Page, message: string | RegExp) {
  return page.getByRole("status").filter({ hasText: message })
}

async function holdFinalExport(page: Page) {
  return page.evaluateHandle(() => {
    type Message = { request?: { previewOnly?: boolean; format: string; quality: number }; scale?: number }
    type Result = { blob: Blob; clippedMemo?: boolean }
    const postMessage = Worker.prototype.postMessage
    const addEventListener = Worker.prototype.addEventListener
    const requests: { format: string; quality: number }[] = []
    const finalWorkers = new WeakSet<Worker>()
    let held: { data: Result; deliver: (result: Result | null) => void } | undefined
    Worker.prototype.postMessage = function (this: Worker, ...args: [Message, (StructuredSerializeOptions | Transferable[])?]) {
      const [{ request, scale }] = args
      if (request && scale === undefined && !request.previewOnly) {
        requests.push({ format: request.format, quality: request.quality })
        finalWorkers.add(this)
      }
      Reflect.apply(postMessage, this, args)
    }
    Worker.prototype.addEventListener = function (
      this: Worker, type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions,
    ) {
      if (type !== "message" || typeof listener !== "function") {
        addEventListener.call(this, type, listener, options)
        return
      }
      addEventListener.call(this, type, (event: Event) => {
        if (!finalWorkers.has(this) || !(event instanceof MessageEvent)) {
          listener.call(this, event)
          return
        }
        held = {
          data: event.data as Result,
          deliver: (data) => listener.call(this, new MessageEvent("message", { data })),
        }
      }, options)
    }
    return {
      requests: () => requests,
      pending: () => held !== undefined,
      release: (outcome?: number | "failure") => {
        if (!held) throw new Error("No final image response is pending")
        const { data, deliver } = held
        held = undefined
        Worker.prototype.postMessage = postMessage
        Worker.prototype.addEventListener = addEventListener
        if (typeof outcome === "number") {
          const padding = new Uint8Array(outcome - data.blob.size)
          data.blob = new Blob([data.blob, padding], { type: data.blob.type })
        }
        deliver(outcome === "failure" ? null : data)
      },
    }
  })
}

async function imageBounds(page: Page, minLeft?: number): Promise<CanvasBox> {
  if (minLeft === undefined) {
    return findCanvasColorBounds(page, [220, 30, 40], { tolerance: 0 })
  }
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const bounds = await findCanvasColorBounds(page, [220, 30, 40], { tolerance: 0 })
    if (bounds.x > minLeft) return bounds
    await paintedFrame(page, 1)
  }
  throw new Error(`Image bounds did not move past x=${minLeft}`)
}

async function fitImage(page: Page) {
  await imageBounds(page)
  await clearMobileSelectionIfVisible(page)
  await page.getByRole("button", { name: "전체 보기", exact: true }).tap()
  await paintedFrame(page)
  return imageBounds(page)
}

async function addAndOpenMemo(page: Page) {
  await clearMobileSelectionIfVisible(page)
  await page.getByRole("button", { name: "메모 추가", exact: true }).tap()
  const target = await page.getByRole("button", { name: "메모 편집", exact: true }).boundingBox()
  assert.ok(target)
  await page.touchscreen.tap(target.x + (target.width / 2), target.y + (target.height / 2))
  const memo = page.getByRole("textbox", { name: "메모", exact: true })
  await memo.and(page.locator(":focus")).waitFor()
  return memo
}

async function reopenMemo(page: Page) {
  await clearMobileSelectionIfVisible(page)
  await page.getByRole("button", { name: "전체 보기", exact: true }).tap()
  await paintedFrame(page)
  const center = await findCanvasColorCenter(page, [255, 255, 255], { tolerance: 0 })
  await page.touchscreen.tap(center.x, center.y)
  const memo = page.getByRole("textbox", { name: "메모", exact: true })
  await memo.and(page.locator(":focus")).waitFor()
  return memo
}

const viewports = [
  { width: 320, height: 480 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 853, height: 308 },
]

test("짧은 모바일 화면에서 메모 경고를 표시하지 않고 다운로드 요청 실패 뒤 다시 JPG를 저장할 수 있다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 320, height: 480 })
  const memo = await addAndOpenMemo(page)
  await memo.fill("작업 참고 메모\n".repeat(8))
  const { sheet } = await openSheet(page)
  await expandSheet(sheet)
  await sheet.getByRole("radiogroup", { name: "파일 형식" }).getByText("JPG", { exact: true }).tap()
  const preview = sheet.getByRole("img", { name: "내보내기 미리보기", exact: true })
  await preview.waitFor()
  assert.equal(await sheet.getByRole("alert").filter({ hasText: "메모가 일부 잘립니다." }).count(), 0)
  const save = await saveControl(sheet)
  await page.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) {
        HTMLAnchorElement.prototype.click = click
        throw new Error("Download unavailable")
      }
      click.call(this)
    }
  })
  const downloads: Download[] = []
  page.on("download", (download) => downloads.push(download))
  await tapVisible(save)
  await canvasToast(page, /다운로드를 요청하지 못했습니다/).waitFor()
  assert.equal(await sheet.count(), 0)
  assert.equal(downloads.length, 0)

  await openSheet(page)
  await expandSheet(sheet)
  await sheet.getByRole("radiogroup", { name: "파일 형식" }).getByText("JPG", { exact: true }).tap()
  await preview.waitFor()
  assert.equal(await sheet.getByRole("alert").filter({ hasText: "메모가 일부 잘립니다." }).count(), 0)
  const result = await downloadImage(page)
  assert.match(result.name, /\.nwlee\.jpg$/)
  assert.equal(result.bytes.readUInt16BE(0), 0xffd8)
  assert.equal(downloads.length, 1)
})

for (const viewport of viewports) {
  test(`${viewport.width}×${viewport.height} 터치 화면에서 시트 본문을 스크롤해 내보내기 설정과 저장에 접근하고 닫으면 초점을 돌린다`, async ({ openContext }) => {
    const title = viewport.width === 320 ? "긴 프로젝트 제목을 가진 이미지 ".repeat(16).trim() : undefined
    const page = await openEditor(openContext, viewport, title)
    const { sheet, trigger, address } = await openSheet(page)
    const formats = sheet.getByRole("radiogroup", { name: "파일 형식" })
    const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
    const heading = sheet.getByRole("heading", { name: "이미지 내보내기", exact: true })
    const previewRegion = sheet.getByRole("region", { name: "내보내기 미리보기 이동" })
    const reset = sheet.getByRole("button", { name: "미리보기 초기화" })
    await expandSheet(sheet)
    if (viewport.width === 320) {
      await previewRegion.getByRole("img", { name: "내보내기 미리보기", exact: true }).waitFor()
    }
    const headingBox = await heading.boundingBox()
    assert.ok(headingBox)
    if (viewport.height <= 480) {
      await scrollSettings(body, "Home")
      const previewImage = previewRegion.getByRole("img", { name: "내보내기 미리보기" })
      await previewImage.waitFor()
      const zoom = sheet.getByRole("slider", { name: "미리보기 배율", exact: true })
      const [previewBefore, imageBefore, zoomBefore] = await Promise.all([
        previewRegion.boundingBox(), previewImage.boundingBox(), zoom.boundingBox(),
      ])
      assert.ok(previewBefore && imageBefore && zoomBefore)
      await scrollSettings(body, "End")
      const [previewAfter, imageAfter, zoomAfter] = await Promise.all([
        previewRegion.boundingBox(), previewImage.boundingBox(), zoom.boundingBox(),
      ])
      assert.ok(previewAfter && imageAfter && zoomAfter)
      assert.ok(previewAfter.y < previewBefore.y)
      assert.ok(Math.abs((zoomAfter.y - zoomBefore.y) - (previewAfter.y - previewBefore.y)) <= 1)
      assert.ok(Math.abs((imageAfter.y - previewAfter.y) - (imageBefore.y - previewBefore.y)) <= 1)
      assert.equal(await sheet.getByRole("status", { name: "현재 미리보기 배율" }).textContent(), "100%")
      assert.deepEqual(await heading.boundingBox(), headingBox)
      await scrollSettings(body, "Home")
    }
    for (const format of ["PNG", "JPG", "SVG"]) {
      await formats.getByText(format, { exact: true }).tap()
      assert.equal(await formats.getByRole("radio", { name: format }).isChecked(), true)
      assert.equal(await sheet.getByRole("slider", { name: "전체 JPG 품질" }).isEnabled(), format === "JPG")
      const note = sheet.getByText("JPG는 손실 압축으로 이미지 품질이 달라질 수 있습니다.", { exact: true })
      assert.equal(await note.isVisible(), format === "JPG")
      const filename = sheet.getByText(new RegExp(`\\.nwlee\\.${format.toLowerCase()}$`))
      const resolution = sheet.getByText(/^\d+\s*×\s*\d+\s*px$/).filter({ visible: true }).last()
      const save = sheet.getByRole("button", { name: "이미지 저장" })
      const image = sheet.getByRole("img", { name: "내보내기 미리보기" })
      await image.waitFor({ state: "visible" })
      const retiredMetadata = sheet.getByText(/^(?:계산 중|예상 용량.*|[\d,]+\s*B|\/)$/).filter({ visible: true })
      assert.equal(await retiredMetadata.count(), 0, `${format} 파일 정보`)
      await scrollSettings(body, "Home")
      for (const control of [previewRegion, reset, formats, save, filename, resolution]) {
        if (control !== previewRegion && control !== reset) await control.scrollIntoViewIfNeeded()
        const box = await control.boundingBox()
        assert.ok(box)
        assert.ok(box.x >= 0 && box.x + box.width <= viewport.width)
        assert.ok(box.y >= 0 && box.y + box.height <= viewport.height, `${control} ${JSON.stringify(box)}`)
      }
      const filenameBox = await filename.boundingBox()
      const resolutionBox = await resolution.boundingBox()
      assert.ok(filenameBox && resolutionBox)
      assert.ok(filenameBox.y + filenameBox.height <= resolutionBox.y + 1)
      const weights = await Promise.all([filename, resolution].map((item) =>
        item.evaluate((element) => Number(getComputedStyle(element).fontWeight)),
      ))
      assert.ok(weights[0] > weights[1])
      const preview = await image.boundingBox()
      assert.ok(preview && preview.width > 0 && preview.height > 0)
      const ratio = await image.evaluate((element) => {
        if (!(element instanceof HTMLImageElement)) throw new Error("Preview image is unavailable")
        return element.naturalWidth / element.naturalHeight
      })
      assert.ok(Math.abs(preview.width / preview.height - ratio) < 0.02)
      const scroll = await body.evaluate((element) => ({
        scrollbar: getComputedStyle(element).scrollbarWidth,
        body: element.scrollHeight - element.clientHeight,
        page: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      }))
      assert.equal(scroll.scrollbar, "none")
      assert.ok(scroll.page <= 1)
      if (viewport.height <= 480) {
        assert.ok(scroll.body > 1)
      }
      assert.deepEqual(await heading.boundingBox(), headingBox)
    }
    assert.equal(await sheet.getByRole("button", { name: /출력 범위 조절|범위 초기화|내보내기 범위 .* 조절/ }).count(), 0)
    await tapVisible(sheet.getByRole("button", { name: "이미지 내보내기 닫기" }))
    await sheet.waitFor({ state: "hidden" })
    assert.equal(page.url(), address)
    await trigger.and(page.locator(":focus")).waitFor()
  })
}

test("모션 감소가 꺼져 있을 때 X와 바깥 탭으로 내보내기 시트와 오버레이가 첫 프레임에 사라진다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const files = page.getByRole("button", { name: "파일 메뉴", exact: true })
  const filesPoint = await touchPoint(files)
  const filesButton = await files.elementHandle()

  for (const input of ["X 버튼", "시트 바깥"]) {
    await test.step(input, async () => {
      const { sheet, trigger } = await openSheet(page)
      const close = sheet.getByRole("button", { name: "이미지 내보내기 닫기", exact: true })
      const point = input === "X 버튼" ? await touchPoint(close) : filesPoint
      const dialog = await sheet.elementHandle()
      const observation = await page.evaluateHandle(({ dialog, filesButton, filesPoint }) => {
        const hit = () => document.elementFromPoint(filesPoint.x, filesPoint.y)
        const backdrop = hit()
        if (!backdrop || dialog.contains(backdrop) || filesButton.contains(backdrop)) {
          throw new Error("시트가 열려 있을 때 오버레이가 파일 메뉴 위치의 터치 입력을 차단해야 한다")
        }
        const state: { firstFrame: { dialogRemoved: boolean; backdropRemoved: boolean; filesReachable: boolean } | null }
          = { firstFrame: null }
        window.addEventListener("click", () => requestAnimationFrame(() => {
          state.firstFrame = {
            dialogRemoved: !dialog.isConnected,
            backdropRemoved: !backdrop.isConnected,
            filesReachable: filesButton.contains(hit()),
          }
        }), { capture: true, once: true })
        return state
      }, { dialog, filesButton, filesPoint })

      await page.touchscreen.tap(point.x, point.y)
      const firstFrame = await page.waitForFunction((state) => state.firstFrame, observation)
      const result = await firstFrame.jsonValue()
      await firstFrame.dispose()
      await observation.dispose()

      await sheet.waitFor({ state: "detached" })
      await trigger.and(page.locator(":focus")).waitFor()
      assert.equal(await page.getByRole("menu", { name: "파일 메뉴", exact: true }).count(), 0)
      assert.deepEqual(result, { dialogRemoved: true, backdropRemoved: true, filesReachable: true })
    })
  }
})

test("모바일 내보내기의 두 높이에서 상단 조작을 숨기고 스와이프로 닫으면 포커스를 복원한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const headerControls = [
    page.getByRole("link", { name: "프로젝트 목록", exact: true }),
    page.getByRole("heading", { level: 1 }),
    page.getByRole("button", { name: "프로젝트 제목 수정", exact: true }),
    page.getByRole("button", { name: "이미지 내보내기", exact: true }),
    page.getByRole("button", { name: "파일 메뉴", exact: true }),
  ]
  const headerElements = await Promise.all(headerControls.map((control) => control.elementHandle()))
  const visibleHeader = () => page.evaluate((elements) => elements.map((element) =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true })), headerElements)
  assert.deepEqual(await visibleHeader(), headerControls.map(() => true))
  const { sheet, trigger } = await openSheet(page)
  const heading = sheetHeading(sheet)
  const preview = sheet.getByRole("region", { name: "내보내기 미리보기 이동", exact: true })
  const image = preview.getByRole("img", { name: "내보내기 미리보기", exact: true })
  await image.waitFor()
  const resting = await touchPoint(heading)
  const previewBox = await preview.boundingBox()
  assert.ok(previewBox)
  const previewHeight = previewBox.height
  assert.deepEqual(await visibleHeader(), headerControls.map(() => false), "기본 높이에서 홈, 제목과 파일 조작을 숨긴다")

  await expandSheet(sheet)
  const expanded = await touchPoint(heading)
  assert.ok(expanded.y < resting.y)
  assert.deepEqual(await visibleHeader(), headerControls.map(() => false), "펼친 높이에서 홈, 제목과 파일 조작을 숨긴다")
  assert.equal((await preview.boundingBox())?.height, previewHeight)
  assert.equal(await sheet.getByRole("button", { name: /내보내기 시트 .*펼치기|내보내기 시트 접기/ }).count(), 0)

  const screenBottom = await page.evaluate(() => innerHeight - 2)
  await swipe(page, expanded, { x: expanded.x, y: screenBottom })
  await sheet.waitFor({ state: "hidden" })
  await trigger.and(page.locator(":focus")).waitFor()
  for (const control of headerControls) await control.waitFor()
  assert.deepEqual(await visibleHeader(), headerControls.map(() => true))

  await openSheet(page)
  assert.ok(Math.abs((await touchPoint(heading)).y - resting.y) <= 1)
  assert.equal((await preview.boundingBox())?.height, previewHeight)
})

test("긴 하향 스와이프가 취소되면 시트가 열려 있고 같은 거리를 놓으면 닫힌다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const { sheet, trigger } = await openSheet(page)
  const heading = sheetHeading(sheet)
  await expandSheet(sheet)
  const expanded = await touchPoint(heading)
  const bottom = await page.evaluate(() => innerHeight - 2)

  await swipe(page, expanded, { x: expanded.x, y: bottom }, "touchCancel")
  await waitForHeadingY(heading, expanded.y)
  const restored = await touchPoint(heading)
  assert.ok(Math.abs(restored.y - expanded.y) <= 1, JSON.stringify({ expanded, restored }))

  await swipe(page, restored, { x: restored.x, y: bottom })
  await sheet.waitFor({ state: "hidden" })
  await trigger.and(page.locator(":focus")).waitFor()
})

test("키보드로 내보내기 본문 상단에 이동한 뒤 아래로 스와이프하면 시트가 기본 높이에 정착한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const { sheet } = await openSheet(page)
  const heading = sheetHeading(sheet)
  const resting = await touchPoint(heading)
  await expandSheet(sheet)
  const expanded = await touchPoint(heading)
  assert.ok(expanded.y < resting.y)

  const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
  await body.press("Home")
  await body.and(page.locator(":focus")).waitFor()
  assert.ok(await body.evaluate((element) => element.scrollTop <= 1))
  const bounds = await body.boundingBox()
  assert.ok(bounds)
  const start = { x: bounds.x + 6, y: bounds.y + 55 }
  assert.equal(await body.evaluate((element, point) =>
    element.contains(document.elementFromPoint(point.x, point.y)), start), true)

  const travel = resting.y - expanded.y
  await swipe(page, start, { x: start.x, y: start.y + travel }, "touchEnd", async () => {
    await setTimeout(180)
  })
  await waitForHeadingY(heading, resting.y)
  assert.ok(Math.abs((await touchPoint(heading)).y - resting.y) <= 1)
  assert.equal(await page.evaluate(() => window.scrollY), 0)
})

test("기본 높이에서 미리보기 배율과 초기화 입력을 차단하고 펼친 높이에서 다시 허용한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const { sheet } = await openSheet(page)
  const heading = sheetHeading(sheet)
  const resting = await touchPoint(heading)
  const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
  const slider = sheet.getByRole("slider", { name: "미리보기 배율", exact: true })
  const reset = sheet.getByRole("button", { name: "미리보기 초기화", exact: true })
  const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율", exact: true })
  const label = sheet.getByText("미리보기 배율", { exact: true })
  const preview = sheet.getByRole("img", { name: "내보내기 미리보기", exact: true })
  const resetAppearance = () => reset.evaluate((element) => {
    const { color, opacity } = getComputedStyle(element)
    return { color, opacity }
  })
  const trackCenter = async () => {
    const [caption, value] = await Promise.all([label.boundingBox(), zoom.boundingBox()])
    assert.ok(caption && value)
    return { x: Math.floor((caption.x + caption.width + value.x) / 2), y: Math.floor(value.y + value.height / 2) }
  }
  const trackSample = ({ x, y }: { x: number; y: number }) => page.screenshot({ clip: { x, y, width: 4, height: 1 } })
  await preview.waitFor()
  const restingAppearance = await resetAppearance()

  await expandSheet(sheet)
  const expanded = await touchPoint(heading)
  assert.equal(await slider.isEnabled(), true)
  await slider.press("End")
  assert.equal(await zoom.textContent(), "400%")
  await body.press("Home")

  await swipe(page, expanded, { x: expanded.x, y: resting.y }, "touchEnd", async () => {
    await setTimeout(180)
  })
  await waitForHeadingY(heading, resting.y)
  const focus = page.locator(":focus")
  for (const control of [slider, reset]) {
    assert.equal(await control.isDisabled(), true)
    await control.focus()
    assert.equal(await control.and(focus).count(), 0)
  }
  await page.keyboard.press("Home")
  await tapVisible(reset)
  assert.equal(await zoom.textContent(), "400%")

  const restingTrack = await trackCenter()
  await page.touchscreen.tap(restingTrack.x, restingTrack.y)
  assert.equal(await zoom.textContent(), "400%")
  const restingTrackColor = await trackSample(restingTrack)

  await expandSheet(sheet)
  assert.deepEqual(restingAppearance, await resetAppearance())
  const expandedTrack = await trackCenter()
  assert.ok(restingTrackColor.equals(await trackSample(expandedTrack)), "두 높이에서 같은 배율의 슬라이더 트랙 색상을 유지한다")
  await page.touchscreen.tap(expandedTrack.x, expandedTrack.y)
  assert.notEqual(await zoom.textContent(), "400%")
  await tapVisible(reset)
  assert.equal(await zoom.textContent(), "100%")
})

test("모바일 내보내기는 미리보기를 스와이프하는 동안 드러난 영역에 파일 설정을 표시한다", async ({ openContext }) => {
  const viewport = { width: 390, height: 540 }
  const page = await openEditor(openContext, viewport)
  const { sheet } = await openSheet(page)
  const heading = sheetHeading(sheet)
  const preview = sheet.getByRole("region", { name: "내보내기 미리보기 이동", exact: true })
  await preview.getByRole("img", { name: "내보내기 미리보기", exact: true }).waitFor()

  const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율" })
  const quality = sheet.getByText("전체 JPG 품질", { exact: true })
  const start = await touchPoint(preview)
  const [initialHeading, initialPreview, initialZoom, initialQuality] = await Promise.all([
    heading.boundingBox(), preview.boundingBox(), zoom.boundingBox(), quality.boundingBox(),
  ])
  assert.ok(initialHeading && initialPreview && initialZoom && initialQuality)
  const coveredHeight = initialQuality.y + initialQuality.height - viewport.height
  const travel = (Math.max(0, coveredHeight) + initialHeading.y) / 2
  assert.ok(travel < start.y)

  await swipe(page, start, { x: start.x, y: start.y - travel }, "touchEnd", async () => {
    await paintedFrame(page, 1)
    const [currentHeading, currentPreview, currentZoom, currentQuality] = await Promise.all([
      heading.boundingBox(), preview.boundingBox(), zoom.boundingBox(), quality.boundingBox(),
    ])
    assert.ok(currentHeading && currentPreview && currentZoom && currentQuality)
    assert.ok(currentHeading.y > 0 && currentHeading.y < initialHeading.y)
    assert.equal(currentPreview.width, initialPreview.width)
    assert.equal(currentPreview.height, initialPreview.height)
    assert.equal(currentZoom.y - currentPreview.y, initialZoom.y - initialPreview.y)
    assert.ok(currentQuality.y > currentHeading.y && currentQuality.y + currentQuality.height < viewport.height)

    const exposed = await quality.evaluate((element, point) => (
      element.contains(document.elementFromPoint(point.x, point.y))
    ), { x: currentQuality.x + currentQuality.width / 2, y: currentQuality.y + currentQuality.height / 2 })
    assert.equal(exposed, true, "드러난 영역에 전체 JPG 품질 설정이 표시되어야 한다")
  })
})

test("한도 상세를 왕복하면 파일 형식, 품질, 미리보기와 초점을 복원한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const { sheet, trigger } = await openSheet(page)
  const preview = sheet.getByRole("region", { name: "내보내기 미리보기 이동", exact: true })
  const image = preview.getByRole("img", { name: "내보내기 미리보기", exact: true })
  await expandSheet(sheet)
  const expanded = await touchPoint(sheetHeading(sheet))
  await sheet.getByRole("radiogroup", { name: "파일 형식" }).getByText("JPG", { exact: true }).tap()
  const quality = sheet.getByRole("slider", { name: "전체 JPG 품질" })
  await quality.press("ArrowLeft")
  const expectedQuality = await quality.inputValue()
  const previewSlider = sheet.getByRole("slider", { name: "미리보기 배율", exact: true })
  const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율" })
  await image.waitFor()
  const originalView = await previewImagePosition(image, preview)
  await previewSlider.press("ArrowRight")
  await preview.press("ArrowDown")
  const selectedZoom = await zoom.textContent()
  const selectedView = await previewImagePosition(image, preview)
  assert.notEqual(selectedZoom, "100%")
  assert.ok(selectedView.y < originalView.y)
  const info = sheet.getByRole("button", { name: "한도 상세", exact: true })
  await info.tap()
  const detail = page.getByRole("dialog", { name: "파일 한도 상세", exact: true })
  await detail.waitFor()
  assert.equal(await detail.getByRole("heading", { name: "파일 한도 상세" }).count(), 1)
  assert.equal(await detail.getByRole("radiogroup", { name: "파일 형식" }).count(), 0)
  for (const name of ["출력 치수", "총 픽셀 수", "파일 용량"]) {
    assert.equal(await detail.getByText(name, { exact: true }).isVisible(), true)
  }
  for (const limit of [/각 12,288 px$/, /28,000,000$/, /^(?:최대 )?64 MiB$/]) {
    await detail.getByText(limit).waitFor()
  }
  const back = detail.getByRole("button", { name: "내보내기 설정으로 돌아가기" })
  await back.and(page.locator(":focus")).waitFor()
  const backPosition = await touchPoint(back)
  const detailHeading = await touchPoint(detail.getByRole("heading", { name: "파일 한도 상세", exact: true }))
  const detailClose = await touchPoint(detail.getByRole("button", { name: "이미지 내보내기 닫기", exact: true }))
  assert.ok(backPosition.x < detailHeading.x && detailHeading.x < detailClose.x)
  await back.tap()
  await info.and(page.locator(":focus")).waitFor()
  assert.deepEqual(await touchPoint(sheetHeading(sheet)), expanded)
  assert.equal(await sheet.getByRole("radio", { name: "JPG" }).isChecked(), true)
  assert.equal(await quality.inputValue(), expectedQuality)
  assert.equal(await zoom.textContent(), selectedZoom)
  assert.deepEqual(await previewImagePosition(image, preview), selectedView)
  await info.tap()
  await back.and(page.locator(":focus")).waitFor()
  await page.keyboard.press("Escape")
  await info.and(page.locator(":focus")).waitFor()
  assert.equal(await quality.inputValue(), expectedQuality)
  assert.equal(await zoom.textContent(), selectedZoom)
  assert.deepEqual(await previewImagePosition(image, preview), selectedView)
  await page.keyboard.press("Escape")
  await sheet.waitFor({ state: "hidden" })
  await trigger.and(page.locator(":focus")).waitFor()
})

for (const viewport of viewports) {
  test(`${viewport.width}×${viewport.height}에서 글자를 확대해도 시트 안에서 JPG 설정, 미리보기와 저장을 사용한다`, async ({ openContext }) => {
    const title = "길게 기록한 프로젝트 제목 ".repeat(8).trim()
    const page = await openEditor(openContext, viewport, title)
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%"
    })
    const { sheet, trigger } = await openSheet(page)
    await expandSheet(sheet)
    const formats = sheet.getByRole("radiogroup", { name: "파일 형식" })
    await formats.getByText("JPG", { exact: true }).tap()
    assert.equal(await formats.getByRole("radio", { name: "JPG" }).isChecked(), true)

    const quality = sheet.getByRole("slider", { name: "전체 JPG 품질" })
    const track = sheet.getByRole("group", { name: "전체 JPG 품질 트랙", exact: true })
    await track.tap()
    assert.ok(Number(await quality.inputValue()) < Number(await quality.getAttribute("max")))

    const preview = sheet.getByRole("img", { name: "내보내기 미리보기" })
    await preview.waitFor()
    const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
    const viewportRegion = sheet.getByRole("region", { name: "내보내기 미리보기 이동" })
    const fit = sheet.getByRole("button", { name: "미리보기 초기화" })
    await scrollSettings(body, "Home")
    const previewBox = await viewportRegion.boundingBox()
    const fitBox = await fit.boundingBox()
    assert.ok(previewBox && fitBox && fitBox.width >= 44 && fitBox.height >= 44)
    assert.ok(fitBox.x + fitBox.width <= previewBox.x + previewBox.width)

    const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율" })
    const zoomTrack = sheet.getByRole("group", { name: "미리보기 배율 트랙", exact: true })
    const zoomTrackBox = await zoomTrack.boundingBox()
    assert.ok(zoomTrackBox && zoomTrackBox.width >= 44 && zoomTrackBox.height >= 44)
    await zoomTrack.tap({ position: { x: zoomTrackBox.width * 0.75, y: zoomTrackBox.height / 2 } })
    await zoom.getByText(/^(310|315)%$/).waitFor()
    await zoomTrack.tap({ position: { x: zoomTrackBox.width / 4, y: zoomTrackBox.height / 2 } })
    await zoom.getByText(/^(135|140)%$/).waitFor()
    await viewportRegion.press("+")
    await fit.tap()
    assert.equal(await zoom.textContent(), "100%")

    const dimensions = sheet.getByText(/^\d+\s*×\s*\d+\s*px$/).filter({ visible: true }).last()
    await dimensions.scrollIntoViewIfNeeded()
    const dimensionsBox = await dimensions.boundingBox()
    assert.ok(dimensionsBox)
    assert.ok(dimensionsBox.x + dimensionsBox.width <= viewport.width)

    const overflow = await sheet.evaluate((element) => ({
      sheetWidth: element.scrollWidth - element.clientWidth,
      sheetHeight: element.scrollHeight - element.clientHeight,
      pageWidth: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      pageHeight: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    }))
    assert.ok(Object.values(overflow).every((distance) => distance <= 1), JSON.stringify(overflow))

    const filename = await sheet.getByRole("group", { name: /\.nwlee\.jpg$/ }).textContent()
    const download = await downloadImage(page)
    assert.ok(filename)
    assert.equal(download.name.normalize(), filename.normalize())
    assert.deepEqual([...download.bytes.subarray(0, 2)], [0xff, 0xd8])
    await sheet.waitFor({ state: "detached" })
    await trigger.and(page.locator(":focus")).waitFor()
  })
}

test("모바일에서 JPG 품질 37은 PNG와 SVG의 100 비활성 상태를 거쳐 복원되고 양 끝값을 고를 수 있다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const { sheet } = await openSheet(page)
  await expandSheet(sheet)
  const formats = sheet.getByRole("radiogroup", { name: "파일 형식" })
  const quality = sheet.getByRole("slider", { name: "전체 JPG 품질" })
  await formats.getByText("JPG", { exact: true }).tap()
  await quality.focus()
  await quality.press("Home")
  assert.equal(await quality.inputValue(), "0")
  for (let step = 0; step < 37; step++) await quality.press("ArrowRight")
  assert.equal(await quality.inputValue(), "37")

  for (const format of ["PNG", "SVG"]) {
    await formats.getByText(format, { exact: true }).tap()
    assert.equal(await quality.isVisible(), true)
    assert.equal(await quality.inputValue(), "100")
    assert.equal(await quality.isDisabled(), true)
    await quality.press("Home")
    assert.equal(await quality.inputValue(), "100")
  }

  await formats.getByText("JPG", { exact: true }).tap()
  assert.equal(await quality.inputValue(), "37")
  assert.equal(await quality.isDisabled(), false)
  await quality.focus()
  await quality.press("Home")
  assert.equal(await quality.inputValue(), "0")
  await quality.press("End")
  assert.equal(await quality.inputValue(), "100")
})

test("모바일에서 미리보기와 JPG 설정 변경은 이미지 저장을 누를 때까지 최종 파일을 생성하지 않는다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const title = await page.getByRole("heading", { level: 1 }).textContent()
  const worker = await page.evaluateHandle(() => {
    type Request = { format: string; quality: number; previewOnly?: boolean }
    type Message = { request?: Request; scale?: number }
    const postMessage = Worker.prototype.postMessage
    const requests: Request[] = []
    const queued: (() => void)[] = []
    let waitingForFirstPreview = true
    Worker.prototype.postMessage = function (this: Worker, ...args: [Message, (StructuredSerializeOptions | Transferable[])?]) {
      const [message] = args
      const send = () => Reflect.apply(postMessage, this, args)
      if (message.request && message.scale === undefined) {
        requests.push(message.request)
        if (waitingForFirstPreview) {
          queued.push(send)
          return
        }
      }
      send()
    }
    return {
      requested: () => requests.length > 0,
      release: () => {
        waitingForFirstPreview = false
        for (const send of queued.splice(0)) send()
      },
      final: () => requests.filter(({ previewOnly }) => !previewOnly).map(({ format, quality }) => ({ format, quality })),
    }
  })
  const { sheet } = await openSheet(page)
  const preview = sheet.getByRole("img", { name: "내보내기 미리보기", exact: true })
  const formats = sheet.getByRole("radiogroup", { name: "파일 형식" })
  const quality = sheet.getByRole("slider", { name: "전체 JPG 품질" })
  const size = sheet.getByText(/^\d+ × \d+ px$/)
  const retiredMetadata = sheet.getByText(/^(?:계산 중|예상 용량.*|[\d,]+\s*B|\/)$/).filter({ visible: true })
  const currentFinalRequests = () => worker.evaluate((probe) => probe.final())

  await page.waitForFunction((probe) => probe.requested(), worker)
  assert.deepEqual(await currentFinalRequests(), [], "시트를 열 때 미리보기만 요청한다")
  assert.equal(await sheet.getByRole("group", { name: `${title}.nwlee.png`, exact: true }).isVisible(), true)
  const dimensions = await size.textContent()
  assert.equal(await retiredMetadata.count(), 0, "PNG 미리보기 생성 중 파일 정보")
  await worker.evaluate((probe) => probe.release())
  await preview.waitFor()
  await expandSheet(sheet)

  async function waitForUpdatedPreview(action: () => Promise<void>) {
    const previous = await preview.getAttribute("src")
    await action()
    await page.waitForFunction(({ image, previous }) => {
      return image instanceof HTMLImageElement && image.src !== previous && image.complete
    }, { image: await preview.elementHandle(), previous })
  }

  for (const format of ["SVG", "JPG"]) {
    await waitForUpdatedPreview(() => formats.getByText(format, { exact: true }).tap())
    assert.deepEqual(await currentFinalRequests(), [], `${format} 선택 후 미리보기만 요청한다`)
    assert.equal(await sheet.getByRole("group", { name: `${title}.nwlee.${format.toLowerCase()}`, exact: true }).isVisible(), true)
    assert.equal(await size.textContent(), dimensions)
    assert.equal(await retiredMetadata.count(), 0, `${format} 미리보기 완료 후 파일 정보`)
  }

  await waitForUpdatedPreview(() => quality.press("Home"))
  assert.equal(await quality.inputValue(), "0")
  assert.deepEqual(await currentFinalRequests(), [], "JPG 품질 변경 후 미리보기만 요청한다")
  const download = await downloadImage(page)
  assert.deepEqual(await currentFinalRequests(), [{ format: "jpg", quality: 0 }])
  assert.equal(download.name, `${title}.nwlee.jpg`)
  assert.equal(download.bytes.readUInt16BE(0), 0xffd8)
  const saved = await sampleAppearance(page, { bytes: Array.from(download.bytes), mimeType: "image/jpeg" })
  assert.equal(`${saved.width} × ${saved.height} px`, dimensions)
})

test("미리보기 디코딩 중 저장하면 첫 프레임에 시트와 오버레이가 사라지고 토스트를 닫아도 PNG를 저장한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const title = await page.getByRole("heading", { level: 1 }).textContent()
  const files = page.getByRole("button", { name: "파일 메뉴", exact: true })
  const filesPoint = await touchPoint(files)
  const filesButton = await files.elementHandle()
  const worker = await holdFinalExport(page)
  const decoding = await page.evaluateHandle(() => {
    const decode = HTMLImageElement.prototype.decode
    let started = false
    let outcome: "decoded" | "failed" | undefined
    let release: () => void = () => undefined
    const ready = new Promise<void>((resolve) => { release = resolve })
    HTMLImageElement.prototype.decode = async function () {
      if (this.src.startsWith("blob:") && !started) {
        started = true
        await ready
        try {
          await decode.call(this)
          outcome = "decoded"
        } catch (error) {
          outcome = "failed"
          throw error
        }
        return
      }
      await decode.call(this)
    }
    return {
      started: () => started,
      outcome: () => outcome,
      release: () => {
        HTMLImageElement.prototype.decode = decode
        release()
      },
    }
  })

  const { sheet, trigger, address } = await openSheet(page)
  await expandSheet(sheet)
  await page.waitForFunction((probe) => probe.started(), decoding)
  const loading = sheet.getByRole("status", { name: "미리보기를 생성하는 중입니다.", exact: true })
  assert.equal(await loading.isVisible(), true)
  const dimensions = await sheet.getByText(/^\d+ × \d+ px$/).textContent()
  const save = await saveControl(sheet)
  assert.equal(await save.isEnabled(), true, "미리보기 디코딩 중에도 저장할 수 있어야 한다")
  const point = await touchPoint(save)
  const dialog = await sheet.elementHandle()
  const observation = await page.evaluateHandle(({ dialog, filesButton, filesPoint, saveStarted }) => {
    const hit = () => document.elementFromPoint(filesPoint.x, filesPoint.y)
    const backdrop = hit()
    if (!backdrop || dialog.contains(backdrop) || filesButton.contains(backdrop)) {
      throw new Error("시트가 열려 있을 때 오버레이가 파일 메뉴 위치의 터치 입력을 차단해야 한다")
    }
    let firstFrame: { dialogRemoved: boolean; backdropRemoved: boolean; filesReachable: boolean; toast: boolean } | undefined
    window.addEventListener("click", () => requestAnimationFrame(() => {
      firstFrame = {
        dialogRemoved: !dialog.isConnected,
        backdropRemoved: !backdrop.isConnected,
        filesReachable: filesButton.contains(hit()),
        toast: Array.from(document.querySelectorAll('[role="status"]')).some((status) => status.textContent === saveStarted),
      }
    }), { capture: true, once: true })
    return { firstFrame: () => firstFrame }
  }, { dialog, filesButton, filesPoint, saveStarted })

  await page.touchscreen.tap(point.x, point.y)
  const firstFrame = await page.waitForFunction((probe) => probe.firstFrame(), observation)
  assert.deepEqual(await firstFrame.jsonValue(), { dialogRemoved: true, backdropRemoved: true, filesReachable: true, toast: true })
  await firstFrame.dispose()
  await observation.dispose()
  await trigger.and(page.locator(":focus")).waitFor()
  assert.equal(page.url(), address)

  await page.waitForFunction((probe) => probe.pending(), worker)
  const toast = canvasToast(page, saveStarted)
  await toast.waitFor()
  assert.equal(await toast.evaluate((element) => element.getAnimations({ subtree: true }).length), 0)
  const downloads: Download[] = []
  page.on("download", (download) => downloads.push(download))
  await tapVisible(page.getByRole("button", { name: "알림 닫기", exact: true }))
  await toast.waitFor({ state: "detached" })
  assert.equal(await sheet.count(), 0)
  assert.equal(downloads.length, 0)
  assert.equal(await decoding.evaluate((probe) => probe.outcome()), undefined)

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    worker.evaluate((probe) => probe.release()),
  ])
  const png = await readDownload(download)
  assert.equal(png.name, `${title}.nwlee.png`)
  assert.equal(png.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  assert.equal(`${png.bytes.readUInt32BE(16)} × ${png.bytes.readUInt32BE(20)} px`, dimensions)
  assert.equal(await decoding.evaluate((probe) => probe.outcome()), undefined)
  assert.equal(await sheet.count(), 0)
  assert.equal(await toast.count(), 0)
  assert.equal(downloads.length, 1)

  await openSheet(page)
  await expandSheet(sheet)
  const preview = sheet.getByRole("img", { name: "내보내기 미리보기", exact: true })
  const priorSource = await preview.getAttribute("src")
  const svg = sheet.getByRole("radiogroup", { name: "파일 형식" }).getByText("SVG", { exact: true })
  await svg.tap()
  await expect
    .poll(() =>
      preview.evaluate((img, prior) => {
        if (!(img instanceof HTMLImageElement)) return false
        return img.complete && (img.getAttribute("src") !== prior)
      }, priorSource),
    )
    .toBe(true)
  const source = await preview.getAttribute("src")
  await decoding.evaluate((probe) => probe.release())
  const decoded = await page.waitForFunction((probe) => probe.outcome(), decoding)
  assert.equal(await decoded.jsonValue(), "decoded")
  await decoded.dispose()
  await paintedFrame(page, 1)
  assert.equal(await preview.getAttribute("src"), source)
})

test("최종 파일을 생성하는 동안 시트를 다시 열어도 중복 저장을 막고 저장 당시 JPG 설정을 유지한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const title = await page.getByRole("heading", { level: 1 }).textContent()
  const worker = await holdFinalExport(page)
  const { sheet } = await openSheet(page)
  await expandSheet(sheet)
  const formats = sheet.getByRole("radiogroup", { name: "파일 형식" })
  const quality = sheet.getByRole("slider", { name: "전체 JPG 품질" })
  await formats.getByText("JPG", { exact: true }).tap()
  await quality.press("Home")
  assert.equal(await quality.inputValue(), "0")
  const dimensions = await sheet.getByText(/^\d+ × \d+ px$/).textContent()
  await tapVisible(await saveControl(sheet))
  await page.waitForFunction((probe) => probe.pending(), worker)
  await canvasToast(page, saveStarted).waitFor()

  await openSheet(page)
  await expandSheet(sheet)
  await formats.getByText("JPG", { exact: true }).tap()
  await quality.press("Home")
  const duplicate = await saveControl(sheet)
  await duplicate.tap({ force: true })
  await sheet.waitFor({ state: "visible" })
  await quality.press("End")
  assert.equal(await quality.inputValue(), "100")
  await formats.getByText("SVG", { exact: true }).tap()
  assert.equal(await formats.getByRole("radio", { name: "SVG" }).isChecked(), true)

  const downloads: Download[] = []
  page.on("download", (download) => downloads.push(download))
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    worker.evaluate((probe) => probe.release()),
  ])
  const result = await readDownload(download)
  assert.equal(result.name, `${title}.nwlee.jpg`)
  assert.equal(result.bytes.readUInt16BE(0), 0xffd8)
  const saved = await sampleAppearance(page, { bytes: Array.from(result.bytes), mimeType: "image/jpeg" })
  assert.equal(`${saved.width} × ${saved.height} px`, dimensions)
  assert.deepEqual(await worker.evaluate((probe) => probe.requests()), [{ format: "jpg", quality: 0 }])
  assert.equal(downloads.length, 1)
  assert.equal(await formats.getByRole("radio", { name: "SVG" }).isChecked(), true)
})

test("출력 너비가 한도보다 1px 크면 시트에 배치 조정 안내를 표시하고 저장을 비활성화한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const center = rectCenter(await fitImage(page))
  await page.touchscreen.tap(center.x, center.y)
  await page.getByRole("button", { name: "상세", exact: true }).tap()
  const properties = page.getByRole("dialog", { name: "이미지 상세", exact: true })
  await swipeToExpand(properties.getByRole("heading", { name: "라벨", exact: true }))
  const keepRatio = properties.getByRole("checkbox", { name: "비율 유지", exact: true })
  if (await keepRatio.isChecked()) await keepRatio.tap()
  const width = properties.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
  await width.fill(String(12_288 - 2 * 32 + 1))
  await width.press("Enter")
  await properties.getByRole("button", { name: "상세 닫기", exact: true }).tap()

  const worker = await holdFinalExport(page)
  const { sheet } = await openSheet(page)
  await expandSheet(sheet)
  const dimensions = await sheet.getByText(/^\d+ × \d+ px$/).textContent()
  assert.match(dimensions ?? "", /^12289 × \d{2,3} px$/)
  await sheet.getByRole("alert").filter({ hasText: /출력 크기 한도를 넘었습니다.*시트를 닫고 배치를 조정/ }).waitFor()
  const save = await saveControl(sheet)
  assert.equal(await save.isDisabled(), true)
  await save.tap({ force: true })
  assert.deepEqual(await worker.evaluate((probe) => probe.requests()), [])
  assert.equal(await sheet.isVisible(), true)
  assert.equal(await canvasToast(page, saveStarted).count(), 0)
})

for (const failure of ["size", "encoding"] as const) {
  test(`최종 파일의 ${failure === "size" ? "64 MiB 초과" : "인코딩 실패"}를 캔버스에 표시하고 다시 열어 저장할 수 있다`, async ({ openContext }) => {
    const page = await openEditor(openContext, { width: 390, height: 844 })
    const maxBytes = 64 * 1024 * 1024
    const worker = await holdFinalExport(page)
    const { sheet } = await openSheet(page)
    await expandSheet(sheet)
    const downloads: Download[] = []
    page.on("download", (download) => downloads.push(download))
    await tapVisible(await saveControl(sheet))
    await page.waitForFunction((probe) => probe.pending(), worker)
    await canvasToast(page, saveStarted).waitFor()
    const outcome: number | "failure" = failure === "size" ? maxBytes + 1 : "failure"
    await worker.evaluate((probe, value) => probe.release(value), outcome)
    const message = failure === "size" ? /파일 크기가 64 MiB를 초과했습니다/ : /이미지.*생성하지 못했습니다/
    await canvasToast(page, message).waitFor()
    assert.equal(await canvasToast(page, saveStarted).count(), 0)
    assert.equal(await sheet.count(), 0)
    assert.equal(downloads.length, 0)

    if (failure === "encoding") {
      await openSheet(page)
      await expandSheet(sheet)
      const result = await downloadImage(page)
      assert.match(result.name, /\.nwlee\.png$/)
      assert.equal(result.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
    } else {
      const retry = await holdFinalExport(page)
      await openSheet(page)
      await expandSheet(sheet)
      await tapVisible(await saveControl(sheet))
      await page.waitForFunction((probe) => probe.pending(), retry)
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        retry.evaluate((probe, bytes) => probe.release(bytes), maxBytes),
      ])
      assert.match(download.suggestedFilename(), /\.nwlee\.png$/)
      const path = await download.path()
      assert.equal((await stat(path)).size, maxBytes)
    }
    assert.equal(downloads.length, 1)
  })
}

for (const outcome of ["success", "failure"] as const) {
  test(`최종 파일 생성 중 다른 프로젝트를 열면 이전 프로젝트의 ${outcome === "success" ? "다운로드를 요청하지" : "오류 안내를 표시하지"} 않는다`, async ({ openContext }) => {
    const page = await openEditor(openContext, { width: 390, height: 844 })
    const worker = await holdFinalExport(page)
    const { sheet, address } = await openSheet(page)
    await expandSheet(sheet)
    const downloads: Download[] = []
    page.on("download", (download) => downloads.push(download))
    await tapVisible(await saveControl(sheet))
    await page.waitForFunction((probe) => probe.pending(), worker)
    await canvasToast(page, saveStarted).waitFor()

    await page.getByRole("link", { name: "프로젝트 목록", exact: true }).tap()
    await page.getByRole("button", { name: "새 프로젝트", exact: true }).tap()
    await page.waitForURL((url) => url.pathname.startsWith("/projects/") && url.href !== address)
    await page.getByRole("button", { name: "이미지 추가", exact: true }).waitFor()
    await worker.evaluate((probe, failed) => probe.release(failed ? "failure" : undefined), outcome === "failure")
    await paintedFrame(page)
    assert.equal(downloads.length, 0)
    assert.equal(await canvasToast(page, /이미지 저장|이미지.*생성하지 못했습니다|다운로드를 요청하지 못했습니다/).count(), 0)
    assert.equal(await sheet.count(), 0)
  })
}

test("모바일에서 본문 스크롤과 미리보기 이동 및 확대가 분리되고 같은 PNG를 저장한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 540 })
  const { sheet } = await openSheet(page)
  const save = sheet.getByRole("button", { name: "이미지 저장" })
  await expect(save).toBeEnabled()
  const size = await sheet.getByText(/^\d+ × \d+ px$/).textContent()
  assert.ok(size)

  const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
  const sheetBefore = await sheet.boundingBox()
  assert.ok(sheetBefore && sheetBefore.y > 0)
  const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율" })
  const surface = sheet.getByRole("region", { name: "내보내기 미리보기 이동", exact: true })
  const image = surface.getByRole("img", { name: "내보내기 미리보기", exact: true })
  assert.equal(await sheet.getByRole("button", { name: "미리보기 초기화", exact: true }).isDisabled(), true)
  const session = await page.context().newCDPSession(page)

  try {
    const restingSurface = await surface.boundingBox()
    const restingImage = await image.boundingBox()
    const restingZoom = await zoom.textContent()
    const restingScroll = await body.evaluate((element) => element.scrollTop)
    assert.ok(restingSurface && restingImage)
    const restingX = restingSurface.x + restingSurface.width / 2
    const restingY = restingSurface.y + restingSurface.height / 2
    assert.equal(await surface.evaluate((element, point) =>
      element.contains(document.elementFromPoint(point.x, point.y)), { x: restingX, y: restingY }), true)
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: restingX, y: restingY }],
    })
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove", touchPoints: [{ x: restingX + 36, y: restingY }],
    })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    assert.deepEqual(await sheet.boundingBox(), sheetBefore)
    assert.equal(await body.evaluate((element) => element.scrollTop), restingScroll)
    assert.deepEqual(await image.boundingBox(), restingImage)
    assert.equal(await zoom.textContent(), restingZoom)

    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [
      { id: 0, x: restingX - 20, y: restingY }, { id: 1, x: restingX + 20, y: restingY },
    ] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [
      { id: 0, x: restingX - 48, y: restingY }, { id: 1, x: restingX + 48, y: restingY },
    ] })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    assert.deepEqual(await sheet.boundingBox(), sheetBefore)
    assert.equal(await body.evaluate((element) => element.scrollTop), restingScroll)
    assert.deepEqual(await image.boundingBox(), restingImage)
    assert.equal(await zoom.textContent(), restingZoom)

    await expandSheet(sheet, surface)
    const heading = sheetHeading(sheet)
    assert.equal(await zoom.textContent(), restingZoom)
    const fullSurface = await surface.boundingBox()
    const fullImage = await image.boundingBox()
    assert.ok(fullSurface && fullImage)
    assert.ok(Math.abs((fullImage.x - fullSurface.x) - (restingImage.x - restingSurface.x)) <= 1)
    assert.ok(Math.abs((fullImage.y - fullSurface.y) - (restingImage.y - restingSurface.y)) <= 1)
    assert.equal(fullImage.width, restingImage.width)
    assert.equal(fullImage.height, restingImage.height)
    const headingElement = await heading.elementHandle()
    await headingElement.waitForElementState("stable")
    const fullHeading = await touchPoint(heading)
    await scrollSettings(body, "Home")
    const previewBeforeScroll = await surface.boundingBox()
    const zoomBeforeScroll = await zoom.boundingBox()
    assert.ok(previewBeforeScroll && zoomBeforeScroll)
    const settings = await body.elementHandle()
    await body.press("End")
    await page.waitForFunction((element) => element.scrollTop > 0 &&
      Math.abs(element.scrollHeight - element.clientHeight - element.scrollTop) <= 1, settings)
    const surfaceElement = await surface.elementHandle()
    await surfaceElement.waitForElementState("stable")
    const previewAfterScroll = await surface.boundingBox()
    const zoomAfterScroll = await zoom.boundingBox()
    assert.ok(previewAfterScroll && zoomAfterScroll)
    const scrollDistance = previewBeforeScroll.y - previewAfterScroll.y
    assert.ok(scrollDistance > 0)
    assert.ok(Math.abs((zoomBeforeScroll.y - zoomAfterScroll.y) - scrollDistance) <= 1)
    assert.deepEqual(await touchPoint(heading), fullHeading)
    const scrollBeforeCancel = await body.evaluate((element) => element.scrollTop)
    const previewBeforeCancel = await previewImagePosition(image, surface)
    await swipe(page, fullHeading, { x: fullHeading.x, y: fullHeading.y + 36 }, "touchCancel")
    await waitForHeadingY(heading, fullHeading.y)
    assert.equal(await body.evaluate((element) => element.scrollTop), scrollBeforeCancel)
    assert.deepEqual(await previewImagePosition(image, surface), previewBeforeCancel)
    await scrollSettings(body, "Home")
    assert.ok(await body.evaluate((element) => element.scrollTop <= 1))
    assert.deepEqual(await touchPoint(heading), fullHeading)
    await scrollSettings(body, "End")
    const before = await downloadImage(page)
    assert.match(before.name, /\.nwlee\.png$/)
    assert.equal(before.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
    const dimensions = `${before.bytes.readUInt32BE(16)} × ${before.bytes.readUInt32BE(20)} px`
    assert.equal(dimensions, size)
    await openSheet(page)
    await expandSheet(sheet)
    await image.waitFor()
    await scrollSettings(body, "Home")
    const box = await surface.boundingBox()
    const bodyBox = await body.boundingBox()
    const [original, originalZoom] = await Promise.all([image.boundingBox(), zoom.boundingBox()])
    assert.ok(box && bodyBox && original && originalZoom)
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2

    const dragStart = { x, y: box.y + box.height / 4 }
    const dragEnd = { x: x + box.width / 8, y: (bodyBox.y + box.y) / 2 }
    assert.equal(await surface.evaluate((element, point) =>
      element.contains(document.elementFromPoint(point.x, point.y)), dragStart), true)
    await swipe(page, dragStart, dragEnd)
    assert.deepEqual(await touchPoint(heading), fullHeading)
    const movedImage = await image.boundingBox()
    assert.ok(movedImage && movedImage.x > original.x && movedImage.y < original.y)
    assert.deepEqual(await surface.boundingBox(), box)
    assert.deepEqual(await zoom.boundingBox(), originalZoom)
    assert.equal(await zoom.textContent(), "100%")
    assert.equal(await body.evaluate((element) => element.scrollTop), 0)

    const initialRadius = 20
    const finalRadius = 48
    const initialZoom = Number.parseInt((await zoom.textContent()) ?? "", 10)
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [
      { id: 0, x: x - initialRadius, y }, { id: 1, x: x + initialRadius, y },
    ] })
    for (const radius of [27, 34, 41, finalRadius]) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [
        { id: 0, x: x - radius, y }, { id: 1, x: x + radius, y },
      ] })
      await paintedFrame(page, 1)
    }
    assert.deepEqual(await touchPoint(heading), fullHeading)
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    const expectedZoom = Math.round(initialZoom * (finalRadius / initialRadius))
    await zoom.getByText(`${expectedZoom}%`, { exact: true }).waitFor()
    const enlarged = await image.boundingBox()
    const enlargedZoom = await zoom.textContent()
    assert.ok(enlarged && enlarged.width > original.width)
    assert.equal(await body.evaluate((element) => element.scrollTop), 0)
    assert.equal(await sheet.getByText(/^\d+ × \d+ px$/).textContent(), size)
    assert.equal(await save.isEnabled(), true)

    const after = await downloadImage(page)
    assert.equal(after.name, before.name)
    assert.deepEqual(after.bytes, before.bytes)

    await openSheet(page)
    await expandSheet(sheet)
    await image.waitFor()
    await scrollSettings(body, "Home")
    assert.equal(await zoom.textContent(), enlargedZoom)
    await sheet.getByRole("button", { name: "미리보기 초기화" }).tap()
    assert.deepEqual(await image.boundingBox(), original)
    assert.equal(await zoom.textContent(), "100%")
    assert.deepEqual(await touchPoint(heading), fullHeading)
  } finally {
    await session.detach()
  }
})

test("모바일에서 키보드로 미리보기 시점과 내보내기 본문을 각각 움직인다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 540 })
  const { sheet } = await openSheet(page)
  await expandSheet(sheet)
  const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
  const preview = sheet.getByRole("region", { name: "내보내기 미리보기 이동", exact: true })
  const image = preview.getByRole("img", { name: "내보내기 미리보기", exact: true })
  const close = sheet.getByRole("button", { name: "이미지 내보내기 닫기", exact: true })
  const slider = sheet.getByRole("slider", { name: "미리보기 배율", exact: true })
  const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율", exact: true })
  const scrollOffset = () => body.evaluate((element) => element.scrollTop)

  await image.waitFor()
  await slider.press("ArrowRight")
  assert.equal(await zoom.textContent(), "105%")
  await slider.press("ArrowLeft")
  assert.equal(await zoom.textContent(), "100%")
  await slider.press("End")
  await zoom.getByText("400%", { exact: true }).waitFor()
  await scrollSettings(body, "End")
  const bottomOffset = await scrollOffset()

  await close.focus()
  await page.keyboard.press("Tab")
  await body.and(page.locator(":focus")).waitFor()
  await page.keyboard.press("Tab")
  await preview.and(page.locator(":focus")).waitFor()
  await page.waitForFunction(({ element, limit }) => element.scrollTop < limit, {
    element: await body.elementHandle(),
    limit: bottomOffset,
  })
  const previewOffset = await scrollOffset()
  assert.ok(previewOffset < bottomOffset, JSON.stringify({ previewOffset, bottomOffset }))
  const viewportBefore = await preview.boundingBox()
  const imageBefore = await image.boundingBox()
  assert.ok(viewportBefore && imageBefore)
  await page.keyboard.press("ArrowDown")
  const imageAfter = await image.boundingBox()
  assert.ok(imageAfter && imageAfter.y < imageBefore.y)
  assert.equal(await scrollOffset(), previewOffset)
  assert.deepEqual(await preview.boundingBox(), viewportBefore)

  await scrollSettings(body, "End")
  const viewportAfter = await preview.boundingBox()
  const imageAfterScroll = await image.boundingBox()
  assert.ok(viewportAfter && viewportAfter.y < viewportBefore.y)
  assert.ok(imageAfterScroll)
  assert.ok(Math.abs((imageAfterScroll.y - viewportAfter.y) - (imageAfter.y - viewportBefore.y)) < 1)
  assert.equal(await zoom.textContent(), "400%")
})

test("모바일에서 독립 메모를 입력한 직후 내보내기를 열면 메모를 저장하되 PNG 출력에서는 제외한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const first = await openSheet(page)
  await expandSheet(first.sheet)
  await first.sheet.getByRole("button", { name: "이미지 저장" }).waitFor({ state: "visible" })
  const baseline = await downloadImage(page)
  await first.sheet.waitFor({ state: "detached" })

  const memo = await addAndOpenMemo(page)
  await memo.fill("새로 입력한 메모")
  assert.equal(await memo.inputValue(), "새로 입력한 메모")

  const second = await openSheet(page)
  await expandSheet(second.sheet)
  await second.sheet.getByRole("button", { name: "이미지 저장" }).waitFor({ state: "visible" })
  const latest = await downloadImage(page)
  assert.deepEqual(latest.bytes, baseline.bytes)
  assert.equal(latest.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  await page.reload()
  assert.equal(await (await reopenMemo(page)).inputValue(), "새로 입력한 메모")
})

test("이미지 라벨에 XML 특수문자가 있어도 유효한 SVG를 저장하고 원본 라벨을 유지한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const center = rectCenter(await fitImage(page))
  await page.touchscreen.tap(center.x, center.y)
  await page.getByRole("button", { name: "상세", exact: true }).tap()
  const detail = page.getByRole("dialog", { name: "이미지 상세", exact: true })
  const labelInput = detail.getByRole("textbox", { name: "이미지 라벨", exact: true })
  const labelText = "A<&>\"'😀"
  await labelInput.fill(labelText)
  await labelInput.press("Enter")
  await detail.getByRole("button", { name: "상세 닫기", exact: true }).tap()
  await detail.waitFor({ state: "hidden" })

  const { sheet } = await openSheet(page)
  await expandSheet(sheet)
  await sheet.getByText("SVG", { exact: true }).tap()
  await scrollSettings(sheet.getByRole("region", { name: "내보내기 설정", exact: true }), "End")
  const svg = await downloadImage(page)
  assert.match(svg.name, /\.nwlee\.svg$/)
  const content = await page.evaluate((source) => {
    const parsed = new DOMParser().parseFromString(source, "image/svg+xml")
    return {
      error: parsed.querySelector("parsererror")?.textContent,
      texts: Array.from(parsed.querySelectorAll("text"), (node) => node.textContent ?? ""),
    }
  }, svg.bytes.toString())
  assert.equal(content.error, undefined)
  assert.ok(content.texts.includes(labelText))

  await page.reload()
  const reloadedCenter = rectCenter(await fitImage(page))
  await page.touchscreen.tap(reloadedCenter.x, reloadedCenter.y)
  await page.getByRole("button", { name: "상세", exact: true }).tap()
  assert.equal(await detail.getByRole("textbox", { name: "이미지 라벨", exact: true }).inputValue(), labelText)
})

test("모바일에서 메모 저장이 실패하면 입력을 보존하고 시트를 열지 않으며 재시도할 수 있다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const memo = await addAndOpenMemo(page)

  const restore = await page.evaluateHandle(() => {
    const transaction = IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction = function (stores, mode, options) {
      const result = transaction.call(this, stores, mode, options)
      const names = typeof stores === "string" ? [stores] : Array.from(stores)
      if (mode === "readwrite" && names.includes("memoUpdates")) queueMicrotask(() => result.abort())
      return result
    }
    return () => { IDBDatabase.prototype.transaction = transaction }
  })
  try {
    await memo.fill("저장 실패 후 남아야 하는 메모")
    await page.getByRole("button", { name: "이미지 내보내기", exact: true }).tap()
    await page.getByRole("alert").filter({ hasText: "이미지 내보내기를 다시 시도" }).waitFor({ state: "visible" })
    assert.equal(await page.getByRole("dialog", { name: "이미지 내보내기", exact: true }).count(), 0)
    assert.equal(await memo.inputValue(), "저장 실패 후 남아야 하는 메모")
  } finally {
    await page.evaluate((resume) => resume(), restore)
    await restore.dispose()
  }

  const { sheet } = await openSheet(page)
  await expandSheet(sheet)
  const saved = await downloadImage(page)
  assert.equal(saved.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  await sheet.waitFor({ state: "detached" })
  await page.reload()
  assert.equal(await (await reopenMemo(page)).inputValue(), "저장 실패 후 남아야 하는 메모")
})

test("모바일 미리보기는 시트를 다시 열면 배율을 유지하고 다른 탭에서 편집하면 배율과 시점만 초기화한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const { sheet, trigger: exportButton, address } = await openSheet(page)
  await expandSheet(sheet)
  const size = sheet.getByText(/^\d+ × \d+ px$/)
  const initial = await size.textContent()
  assert.ok(initial)
  const preview = sheet.getByRole("region", { name: "내보내기 미리보기 이동" })
  const image = preview.getByRole("img", { name: "내보내기 미리보기" })
  const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율" })
  await image.waitFor()
  await paintedFrame(page, 1)
  const imageTop = async () => (await previewImagePosition(image, preview)).y
  const initialTop = await imageTop()
  const initialWidth = await image.evaluate((element) => (element as HTMLImageElement).naturalWidth)
  await preview.press("ArrowDown")
  const deadline = Date.now() + 5000
  while (Date.now() < deadline && (await imageTop()) >= initialTop) await paintedFrame(page, 1)
  assert.ok((await imageTop()) < initialTop)
  await preview.press("+")

  const other = await page.context().newPage()
  other.setDefaultTimeout(5000)
  await other.goto(address)
  const center = rectCenter(await fitImage(other))
  await other.touchscreen.tap(center.x, center.y)
  const trigger = other.getByRole("button", { name: "상세", exact: true })
  await trigger.waitFor({ state: "visible" })
  await trigger.tap()
  const panel = other.getByRole("dialog", { name: "이미지 상세", exact: true })
  await panel.waitFor({ state: "visible" })
  const width = panel.getByRole("spinbutton", { name: "이미지 너비 (px)" })
  const originalWidth = await width.inputValue()
  const imageWidth = 200
  const exportMargin = 32
  await width.fill(String(imageWidth))
  await width.press("Enter")
  const outputWidth = imageWidth + (2 * exportMargin)
  await sheet.getByText(new RegExp(`^${outputWidth} × \\d+ px$`)).waitFor()
  assert.notEqual(await size.textContent(), initial)
  assert.equal(await zoom.textContent(), "100%")
  await preview.and(page.locator(":focus")).waitFor()
  const changedSize = await size.textContent()
  const changed = await downloadImage(page)
  assert.equal(`${changed.bytes.readUInt32BE(16)} × ${changed.bytes.readUInt32BE(20)} px`, changedSize)

  await openSheet(page)
  await expandSheet(sheet)
  await preview.focus()
  await width.fill(originalWidth)
  await width.press("Enter")
  await sheet.getByText(initial, { exact: true }).waitFor()
  assert.equal(await zoom.textContent(), "100%")
  await preview.and(page.locator(":focus")).waitFor()
  await page.waitForFunction(({ element, width }) => element instanceof HTMLImageElement && element.naturalWidth === width, {
    element: await image.elementHandle(), width: initialWidth,
  })
  assert.ok(Math.abs(await imageTop() - initialTop) < 1)

  await preview.press("+")
  assert.equal(await zoom.textContent(), "125%")
  await tapVisible(sheet.getByRole("button", { name: "이미지 내보내기 닫기" }))
  await sheet.waitFor({ state: "hidden" })
  await exportButton.and(page.locator(":focus")).waitFor()
  await openSheet(page)
  assert.equal(await zoom.textContent(), "125%")
})

test("모바일 시트를 닫아도 캔버스 선택과 터치로 옮긴 시점이 유지된다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 })
  const bounds = await fitImage(page)
  const center = rectCenter(bounds)
  await page.touchscreen.tap(center.x, center.y)
  const detailTrigger = page.getByRole("button", { name: "상세", exact: true })
  await detailTrigger.waitFor({ state: "visible" })
  const surface = await page.getByRole("region", { name: "캔버스", exact: true }).boundingBox()
  assert.ok(surface)
  const aboveImageY = bounds.y - 80
  const belowImageY = (bounds.y + bounds.height) + 60
  const x = surface.x + 24
  const y = aboveImageY >= (surface.y + 100) ? aboveImageY : belowImageY
  const session = await page.context().newCDPSession(page)
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 24, y }] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 48, y }] })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  } finally {
    await session.detach()
  }
  const moved = await imageBounds(page, bounds.x + 20)
  assert.ok(moved.x > bounds.x + 20)
  await paintedFrame(page)
  const before = await imageBounds(page)
  const { sheet } = await openSheet(page)
  await tapVisible(sheet.getByRole("button", { name: "이미지 내보내기 닫기" }))
  await sheet.waitFor({ state: "hidden" })
  await detailTrigger.waitFor()
  await paintedFrame(page)
  assert.deepEqual(await imageBounds(page), before)
  assert.equal(await detailTrigger.isVisible(), true)
})

async function sampleAppearance(page: Page, source: { url: string } | { bytes: number[]; mimeType: string }) {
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

test("모바일 바텀 시트의 PNG SVG JPG 미리보기와 저장 파일에 불투명도와 내부 테두리를 반영하고 메모는 제외한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 390, height: 844 }, undefined, true)
  const center = rectCenter(await fitImage(page))
  await page.touchscreen.tap(center.x, center.y)
  await page.getByRole("button", { name: "상세", exact: true }).tap()
  const panel = page.getByRole("dialog", { name: "이미지 상세", exact: true })
  await swipeToExpand(panel.getByRole("heading", { name: "라벨", exact: true }))
  const opacity = panel.getByLabel("불투명도 (%)", { exact: true })
  await opacity.fill("40")
  await opacity.press("Enter")
  const borderWidth = panel.getByRole("spinbutton", { name: "테두리 굵기", exact: true })
  await borderWidth.fill("8")
  await borderWidth.press("Enter")
  await panel.getByRole("button", { name: "테두리 색상", exact: true }).tap()
  const picker = panel.getByRole("dialog", { name: "테두리 색상", exact: true })
  const code = picker.getByRole("textbox", { name: "HEX", exact: true })
  await code.fill("#2A6BCD")
  await code.press("Enter")
  await picker.getByRole("button", { name: "뒤로", exact: true }).tap()
  await panel.getByRole("button", { name: "상세 닫기", exact: true }).tap()
  await panel.waitFor({ state: "hidden" })

  await clearMobileSelectionIfVisible(page)
  await page.getByRole("button", { name: "메모 추가", exact: true }).tap()

  for (const format of ["PNG", "SVG", "JPG"] as const) {
    const { sheet } = await openSheet(page)
    await expandSheet(sheet)
    const formats = sheet.getByRole("radiogroup", { name: "파일 형식" })
    const preview = sheet.getByRole("img", { name: "내보내기 미리보기", exact: true })
    await preview.waitFor({ state: "visible" })
    const previous = await preview.getAttribute("src")
    await formats.getByText(format, { exact: true }).tap()
    if (format !== "PNG") {
      await expect
        .poll(() =>
          preview.evaluate((img, oldSource) => {
            if (!(img instanceof HTMLImageElement)) return false
            return img.complete && (img.src !== oldSource)
          }, previous),
        )
        .toBe(true)
    }
    const url = await preview.getAttribute("src")
    assert.ok(url)
    const shown = await sampleAppearance(page, { url })
    const dimensions = await sheet.getByText(/^\d+ × \d+ px$/).textContent()
    const downloaded = await downloadImage(page)
    assert.match(downloaded.name, new RegExp(`\\.nwlee\\.${format.toLowerCase()}$`))
    const mimeType = format === "JPG" ? "image/jpeg" : format === "SVG" ? "image/svg+xml" : "image/png"
    const saved = await sampleAppearance(page, { bytes: Array.from(downloaded.bytes), mimeType })
    assert.equal(`${saved.width} × ${saved.height} px`, dimensions)
    for (const sample of [shown, saved]) {
      const tolerance = format === "JPG" ? 8 : 2
      const expectedImage = format === "JPG" ? [241, 165, 169, 255] : [220, 30, 40, 102]
      const expectedEmpty = format === "JPG" ? [255, 255, 255, 255] : [0, 0, 0, 0]
      for (const [actual, expected] of [
        [sample.image, expectedImage], [sample.transparent, expectedEmpty],
        [sample.border, [42, 107, 205, 255]], [sample.margin, expectedEmpty],
      ]) {
        for (let channel = 0; channel < 4; channel++) {
          assert.ok(Math.abs(actual[channel] - expected[channel]) <= tolerance,
            `${format} channel ${channel}: expected ${expected[channel]}, received ${actual[channel]}`)
        }
      }
    }
  }
})

test("모바일 내보내기에서 설정 본문을 스크롤한 뒤 한도 상세를 왕복해도 스크롤 위치와 초점을 보존한다", async ({ openContext }) => {
  const page = await openEditor(openContext, { width: 320, height: 480 })
  const { sheet } = await openSheet(page)
  await expandSheet(sheet)

  const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
  await scrollSettings(body, "End")
  const scrolledTop = await body.evaluate((element) => element.scrollTop)
  assert.ok(scrolledTop > 0)

  const info = sheet.getByRole("button", { name: "한도 상세", exact: true })
  const detail = page.getByRole("dialog", { name: "파일 한도 상세", exact: true })
  const back = detail.getByRole("button", { name: "내보내기 설정으로 돌아가기", exact: true })

  await tapVisible(info)
  await detail.waitFor({ state: "visible" })
  await back.and(page.locator(":focus")).waitFor()

  await tapVisible(back)
  await info.and(page.locator(":focus")).waitFor()
  await paintedFrame(page, 2)
  const restoredTop = await body.evaluate((element) => element.scrollTop)
  assert.ok(restoredTop > 0)
  assert.ok(Math.abs(restoredTop - scrolledTop) <= 1)

  await tapVisible(info)
  await back.and(page.locator(":focus")).waitFor()
  await page.keyboard.press("Escape")
  await info.and(page.locator(":focus")).waitFor()
  await paintedFrame(page, 2)
  const afterEscapeTop = await body.evaluate((element) => element.scrollTop)
  assert.ok(afterEscapeTop > 0)
  assert.ok(Math.abs(afterEscapeTop - scrolledTop) <= 1)
})
