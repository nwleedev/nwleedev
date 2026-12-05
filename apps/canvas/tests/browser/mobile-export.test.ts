import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { BlobReader, BlobWriter, TextReader, ZipWriter } from "@zip.js/zip.js"
import { chromium, type Locator, type Page } from "playwright"

const origin = "http://127.0.0.1:5173"
const temporaryRoot = new URL("../../../../temps/", import.meta.url)

async function openEditor(t: TestContext, viewport: { width: number; height: number }, title?: string, transparent = false) {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-mobile-export-", temporaryRoot)))
  const context = await chromium.launchPersistentContext(profile, {
    viewport, hasTouch: true, deviceScaleFactor: 1, reducedMotion: "reduce",
  })
  t.after(async () => {
    await context.close()
    await rm(profile, { recursive: true, force: true })
  })

  const page = context.pages()[0]
  page.setDefaultTimeout(5000)
  await page.goto(origin)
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
    await writer.add("originals/0", new BlobReader(new Blob([image], { type: "image/png" })), { level: 0 })
    const archive = await writer.close()
    const chooser = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).tap()
    await (await chooser).setFiles({ name: "reference.zip", mimeType: "application/zip",
      buffer: Buffer.from(await archive.arrayBuffer()) })
    const importDialog = page.getByRole("dialog", { name: "프로젝트 불러오기" })
    await importDialog.getByRole("button", { name: "불러오기", exact: true }).tap()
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
  const data = await page.evaluate((hasTransparentArea) => {
    const canvas = document.createElement("canvas")
    canvas.width = 160
    canvas.height = 100
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    context.fillStyle = "rgb(220, 30, 40)"
    context.fillRect(0, 0, hasTransparentArea ? canvas.width / 2 : canvas.width, canvas.height)
    return canvas.toDataURL("image/png").split(",")[1]
  }, transparent)
  return Buffer.from(data, "base64")
}

async function upload(page: Page, transparent = false) {
  const image = await imageBytes(page, transparent)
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
  assert.equal(page.url(), address)
  assert.equal(await sheet.evaluate((element) => element.contains(document.activeElement)), true)
  return { sheet, trigger, address }
}

async function scrollSettings(body: Locator, key: "Home" | "End") {
  await body.evaluate((element, edge) => {
    element.scrollTop = edge === "Home" ? 0 : element.scrollHeight - element.clientHeight
  }, key)
  await body.page().waitForFunction(({ element, key }) => {
    const target = key === "Home" ? 0 : element.scrollHeight - element.clientHeight
    return Math.abs(target - element.scrollTop) <= 1
  }, { element: await body.elementHandle(), key })
  await body.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  }))
}

async function downloadImage(page: Page) {
  const ready = page.waitForEvent("download")
  await page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
    .getByRole("button", { name: "이미지 저장" }).tap()
  const download = await ready
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
  return { name: download.suggestedFilename(), bytes: Buffer.concat(chunks) }
}

async function imageBounds(page: Page, minLeft?: number) {
  const result = await page.waitForFunction((minimum) => {
    const canvas = document.querySelector('[role="region"][aria-label="캔버스"] canvas')
    if (!(canvas instanceof HTMLCanvasElement)) return false
    const context = canvas.getContext("2d")
    if (!context) return false
    const { width, height } = canvas
    const { data } = context.getImageData(0, 0, width, height)
    let left = width
    let right = -1
    let top = height
    let bottom = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4
        if (data[index] !== 220 || data[index + 1] !== 30 || data[index + 2] !== 40) continue
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    if (right < left || bottom < top) return false
    const box = canvas.getBoundingClientRect()
    if (minimum !== undefined && left + box.left <= minimum) return false
    return { left: left + box.left, right: right + box.left, top: top + box.top, bottom: bottom + box.top }
  }, minLeft)
  return result.jsonValue() as Promise<{ left: number; right: number; top: number; bottom: number }>
}

async function fitImage(page: Page) {
  await imageBounds(page)
  await page.getByRole("button", { name: "전체 보기", exact: true }).tap()
  await page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas").first().evaluate(() =>
    new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
  return imageBounds(page)
}

async function openMemo(page: Page) {
  const bounds = await fitImage(page)
  const x = (bounds.left + bounds.right) / 2
  await page.touchscreen.tap(x, (bounds.top + bounds.bottom) / 2)
  const target = await page.getByRole("button", { name: "메모 편집", exact: true }).boundingBox()
  assert.ok(target)
  const memoX = target.x + target.width / 2
  const memoY = target.y + target.height / 2
  await page.touchscreen.tap(memoX, memoY)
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

test("짧은 모바일 화면에서 메모 경고와 저장 오류가 함께 표시되어도 배치가 유지된다", async (t) => {
  const page = await openEditor(t, { width: 320, height: 480 })
  const memo = await openMemo(page)
  await memo.fill("작업 참고 메모\n".repeat(8))
  const { sheet } = await openSheet(page)
  await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
  await sheet.getByRole("radiogroup", { name: "파일 형식" }).getByText("JPG", { exact: true }).tap()
  const warning = sheet.getByRole("alert").filter({ hasText: "메모가 일부 잘립니다." })
  const preview = sheet.getByRole("img", { name: "내보내기 미리보기", exact: true })
  const save = sheet.getByRole("button", { name: "이미지 저장", exact: true })
  const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
  await warning.waitFor()
  await preview.waitFor()
  await scrollSettings(body, "End")
  const before = [await preview.boundingBox(), await save.boundingBox()]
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
  await save.tap()
  await sheet.getByRole("alert").filter({ hasText: /다운로드를 요청하지 못했습니다/ }).waitFor()
  assert.equal(await warning.isVisible(), true)
  assert.deepEqual([await preview.boundingBox(), await save.boundingBox()], before)
  const result = await downloadImage(page)
  assert.match(result.name, /\.nwlee\.jpg$/)
})

for (const viewport of viewports) {
  test(`${viewport.width}×${viewport.height} 터치 화면에서 시트 본문을 스크롤해 내보내기 설정과 저장에 접근하고 닫으면 초점을 돌린다`, async (t) => {
    const title = viewport.width === 320 ? "긴 프로젝트 제목을 가진 이미지 ".repeat(16).trim() : undefined
    const page = await openEditor(t, viewport, title)
    const { sheet, trigger, address } = await openSheet(page)
    const formats = sheet.getByRole("radiogroup", { name: "파일 형식" })
    const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
    const heading = sheet.getByRole("heading", { name: "이미지 내보내기", exact: true })
    const previewRegion = sheet.getByRole("region", { name: "내보내기 미리보기 이동" })
    const reset = sheet.getByRole("button", { name: "미리보기 초기화" })
    await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
    if (viewport.width === 320) {
      await previewRegion.getByRole("img", { name: "내보내기 미리보기", exact: true }).waitFor()
    }
    const headingBox = await heading.boundingBox()
    assert.ok(headingBox)
    if (viewport.width === 320) {
      const box = await body.boundingBox()
      assert.ok(box)
      const x = box.x + 8
      const y = box.y + box.height * 0.75
      const session = await page.context().newCDPSession(page)
      try {
        await session.send("Input.synthesizeScrollGesture", { x, y, yDistance: -72, gestureSourceType: "touch" })
      } finally {
        await session.detach()
      }
      await page.waitForFunction((element) => element.scrollTop > 0, await body.elementHandle())
      assert.deepEqual(await heading.boundingBox(), headingBox)
    }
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
      await scrollSettings(body, "Home")
    }
    for (const format of ["PNG", "JPG", "SVG"]) {
      await formats.getByText(format, { exact: true }).tap()
      assert.equal(await formats.getByRole("radio", { name: format }).isChecked(), true)
      assert.equal(await sheet.getByRole("slider", { name: "전체 JPG 품질" }).isEnabled(), format === "JPG")
      const note = sheet.getByText("JPG는 손실 압축으로 이미지 품질이 달라질 수 있습니다.", { exact: true })
      assert.equal(await note.isVisible(), format === "JPG")
      const filename = sheet.getByText(new RegExp(`\\.nwlee\\.${format.toLowerCase()}$`))
      const resolution = viewport.width === 320 ? sheet.getByText(/^\d+×\d+px$/) : sheet.getByText(/^\d+ × \d+ px$/)
      const capacity = viewport.width === 320 ? sheet.getByText(/^\d+ B$/) : sheet.getByText(/^예상 용량 [\d,]+바이트/)
      const save = sheet.getByRole("button", { name: "이미지 저장" })
      await capacity.waitFor()
      await scrollSettings(body, "Home")
      for (const control of [previewRegion, reset, formats, save, filename, resolution, capacity]) {
        if (control !== previewRegion && control !== reset) await control.scrollIntoViewIfNeeded()
        const box = await control.boundingBox()
        assert.ok(box)
        assert.ok(box.x >= 0 && box.x + box.width <= viewport.width)
        assert.ok(box.y >= 0 && box.y + box.height <= viewport.height, `${control} ${JSON.stringify(box)}`)
      }
      const filenameBox = await filename.boundingBox()
      const resolutionBox = await resolution.boundingBox()
      const capacityBox = await capacity.boundingBox()
      assert.ok(filenameBox && resolutionBox && capacityBox)
      assert.ok(filenameBox.y + filenameBox.height <= resolutionBox.y + 1)
      assert.ok(Math.abs(resolutionBox.y - capacityBox.y) <= 2)
      const weights = await Promise.all([filename, resolution, capacity].map((item) =>
        item.evaluate((element) => Number(getComputedStyle(element).fontWeight)),
      ))
      assert.ok(weights[0] > weights[1] && weights[0] > weights[2])
      const image = sheet.getByRole("img", { name: "내보내기 미리보기" })
      await image.waitFor({ state: "visible" })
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
    await sheet.getByRole("button", { name: "이미지 내보내기 닫기" }).tap()
    await sheet.waitFor({ state: "hidden" })
    assert.equal(page.url(), address)
    await trigger.and(page.locator(":focus")).waitFor()
  })
}

test("모바일 내보내기 시트를 터치로 펼치고 접어도 미리보기 높이가 유지되고 한도 상세에서 설정으로 돌아온다", async (t) => {
  const size = { width: 390, height: 844 }
  const page = await openEditor(t, size)
  const { sheet, trigger } = await openSheet(page)
  const preview = sheet.getByRole("region", { name: "내보내기 미리보기 이동" })
  const expand = sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" })
  await preview.getByRole("img", { name: "내보내기 미리보기", exact: true }).waitFor()
  const resting = await sheet.boundingBox()
  const restingPreview = await preview.boundingBox()
  assert.ok(resting && restingPreview)
  assert.ok(resting.height < size.height)
  assert.equal(resting.y + resting.height, size.height)
  const collapse = sheet.getByRole("button", { name: "내보내기 시트 접기" })
  const dragDistance = (size.height - resting.height) / 2
  const settings = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
  const session = await page.context().newCDPSession(page)
  try {
    for (const { handle, distance, startHeight, endHeight, next } of [
      { handle: expand, distance: -dragDistance, startHeight: resting.height, endHeight: size.height, next: collapse },
      { handle: collapse, distance: dragDistance, startHeight: size.height, endHeight: resting.height, next: expand },
    ]) {
      const box = await handle.boundingBox()
      const sheetBounds = await sheet.boundingBox()
      assert.ok(box && sheetBounds)
      const x = box.x - (box.x - sheetBounds.x) / 2
      const y = box.y + box.height / 2
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
      for (const fraction of [0.25, 0.5, 0.75, 1]) {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ x, y: y + distance * fraction }],
        })
      }
      const dragging = await sheet.boundingBox()
      assert.ok(dragging)
      assert.ok(dragging.height > Math.min(startHeight, endHeight))
      assert.ok(dragging.height < Math.max(startHeight, endHeight))
      assert.equal((await preview.boundingBox())?.height, restingPreview.height)
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
      await next.waitFor()
      assert.equal((await sheet.boundingBox())?.height, endHeight)
      assert.equal((await preview.boundingBox())?.height, restingPreview.height)
    }
  } finally {
    await session.detach()
  }
  await expand.tap()
  await collapse.waitFor()
  await collapse.press("Enter")
  await expand.waitFor()
  assert.deepEqual(await sheet.boundingBox(), resting)

  await page.setViewportSize({ width: size.width, height: 540 })
  await expand.tap()
  await collapse.waitFor()
  await scrollSettings(settings, "End")
  const scrollBeforeCancel = await settings.evaluate((element) => element.scrollTop)
  assert.ok(scrollBeforeCancel > 0)
  const cancelHandle = await collapse.boundingBox()
  assert.ok(cancelHandle)
  const cancelX = cancelHandle.x - cancelHandle.x / 2
  const cancelY = cancelHandle.y + cancelHandle.height / 2
  const cancelSession = await page.context().newCDPSession(page)
  try {
    await cancelSession.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: cancelX, y: cancelY }],
    })
    await cancelSession.send("Input.dispatchTouchEvent", {
      type: "touchMove", touchPoints: [{ x: cancelX, y: cancelY + 90 }],
    })
    await page.waitForFunction((element) => {
      const height = element.getBoundingClientRect().height
      return height < window.innerHeight && height > 0
    }, await sheet.elementHandle())
    await cancelSession.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] })
    await page.waitForFunction((element) => element.getBoundingClientRect().height === window.innerHeight,
      await sheet.elementHandle())
    assert.equal(await settings.evaluate((element) => element.scrollTop), scrollBeforeCancel)
    await collapse.waitFor()
  } finally {
    await cancelSession.detach()
  }
  await page.setViewportSize(size)
  await page.waitForFunction((element) => element.getBoundingClientRect().height === window.innerHeight,
    await sheet.elementHandle())

  const dismissHandle = await collapse.boundingBox()
  assert.ok(dismissHandle)
  const dismissX = dismissHandle.x - dismissHandle.x / 2
  const dismissY = dismissHandle.y + dismissHandle.height / 2
  const dismissSession = await page.context().newCDPSession(page)
  try {
    await dismissSession.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: dismissX, y: dismissY }],
    })
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      await dismissSession.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x: dismissX, y: dismissY + (size.height - dismissY) * fraction }],
      })
    }
    await dismissSession.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await sheet.waitFor({ state: "hidden" })
    await trigger.and(page.locator(":focus")).waitFor()
  } finally {
    await dismissSession.detach()
  }
  await openSheet(page)
  assert.deepEqual(await sheet.boundingBox(), resting)

  await expand.tap()
  await collapse.waitFor()
  const expanded = await sheet.boundingBox()
  await sheet.getByRole("radiogroup", { name: "파일 형식" }).getByText("JPG", { exact: true }).tap()
  const quality = sheet.getByRole("slider", { name: "전체 JPG 품질" })
  await quality.press("ArrowLeft")
  const expectedQuality = await quality.inputValue()
  const previewSlider = sheet.getByRole("slider", { name: "미리보기 배율", exact: true })
  const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율" })
  await previewSlider.press("ArrowRight")
  const selectedZoom = await zoom.textContent()
  assert.notEqual(selectedZoom, "100%")
  const info = sheet.getByRole("button", { name: "한도 상세", exact: true })
  await info.tap()
  const detail = page.getByRole("dialog", { name: "파일 한도 상세", exact: true })
  await detail.waitFor()
  assert.equal(await detail.getByRole("heading", { name: "파일 한도 상세" }).count(), 1)
  assert.equal(await detail.getByRole("radiogroup", { name: "파일 형식" }).count(), 0)
  for (const name of ["출력 치수", "총 픽셀 수", "파일 용량"]) {
    assert.equal(await detail.getByText(name, { exact: true }).isVisible(), true)
  }
  const back = detail.getByRole("button", { name: "내보내기 설정으로 돌아가기" })
  await back.and(page.locator(":focus")).waitFor()
  await back.tap()
  await info.and(page.locator(":focus")).waitFor()
  assert.deepEqual(await sheet.boundingBox(), expanded)
  assert.equal(await quality.inputValue(), expectedQuality)
  await info.tap()
  await back.and(page.locator(":focus")).waitFor()
  await page.keyboard.press("Escape")
  await info.and(page.locator(":focus")).waitFor()
  assert.equal(await quality.inputValue(), expectedQuality)
  assert.equal(await zoom.textContent(), selectedZoom)
  await page.keyboard.press("Escape")
  await sheet.waitFor({ state: "hidden" })
})

for (const viewport of viewports) {
  test(`${viewport.width}×${viewport.height}에서 글자를 확대해도 시트 안에서 JPG 설정, 미리보기와 저장을 사용한다`, async (t) => {
    const title = "길게 기록한 프로젝트 제목 ".repeat(8).trim()
    const page = await openEditor(t, viewport, title)
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%"
    })
    const { sheet, trigger } = await openSheet(page)
    await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
    const formats = sheet.getByRole("radiogroup", { name: "파일 형식" })
    await formats.getByText("JPG", { exact: true }).tap()
    assert.equal(await formats.getByRole("radio", { name: "JPG" }).isChecked(), true)

    const quality = sheet.getByRole("slider", { name: "전체 JPG 품질" })
    const track = sheet.locator(".percent-track").filter({
      has: page.getByRole("slider", { name: "전체 JPG 품질" }),
    })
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
    const zoomTrack = sheet.locator(".percent-track").filter({
      has: page.getByRole("slider", { name: "미리보기 배율", exact: true }),
    })
    const zoomTrackBox = await zoomTrack.boundingBox()
    assert.ok(zoomTrackBox && zoomTrackBox.width >= 44 && zoomTrackBox.height >= 44)
    await zoomTrack.tap({ position: { x: zoomTrackBox.width * 0.75, y: zoomTrackBox.height / 2 } })
    await zoom.getByText(/^(310|315)%$/).waitFor()
    await zoomTrack.tap({ position: { x: zoomTrackBox.width / 4, y: zoomTrackBox.height / 2 } })
    await zoom.getByText(/^(135|140)%$/).waitFor()
    await viewportRegion.press("+")
    await fit.tap()
    assert.equal(await zoom.textContent(), "100%")

    const dimensions = sheet.getByText(/^\d+×\d+px$/)
    const capacity = sheet.getByText(/^\d+(?:\.\d+)? (?:B|KiB|MiB)$/)
    await capacity.waitFor()
    await capacity.scrollIntoViewIfNeeded()
    const fileGeometry = await Promise.all([dimensions.boundingBox(), capacity.boundingBox()])
    const [dimensionsBox, capacityBox] = fileGeometry
    assert.ok(dimensionsBox && capacityBox)
    assert.ok(Math.abs(dimensionsBox.y - capacityBox.y) <= 1)
    assert.ok(capacityBox.x + capacityBox.width <= viewport.width)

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
    await sheet.getByRole("button", { name: "이미지 내보내기 닫기" }).tap()
    await sheet.waitFor({ state: "hidden" })
    await trigger.and(page.locator(":focus")).waitFor()
  })
}

test("모바일에서 JPG 품질 37은 PNG와 SVG의 100 비활성 상태를 거쳐 복원되고 양 끝값을 고를 수 있다", async (t) => {
  const page = await openEditor(t, { width: 390, height: 844 })
  const { sheet } = await openSheet(page)
  await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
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

test("모바일에서 본문 스크롤과 미리보기 이동 및 확대가 분리되고 같은 PNG를 저장한다", async (t) => {
  const page = await openEditor(t, { width: 390, height: 844 })
  const { sheet } = await openSheet(page)
  const save = sheet.getByRole("button", { name: "이미지 저장" })
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "이미지 저장")
    return button instanceof HTMLButtonElement && !button.disabled
  })
  const size = await sheet.getByText(/^\d+ × \d+ px$/).textContent()
  const capacity = await sheet.getByText(/^예상 용량 [\d,]+바이트/).textContent()
  assert.ok(size && capacity)

  const body = sheet.getByRole("region", { name: "내보내기 설정", exact: true })
  const sheetBefore = await sheet.boundingBox()
  assert.ok(sheetBefore)
  const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율" })
  const preview = sheet.getByRole("region", { name: "내보내기 미리보기 이동" })
  const surface = preview.locator(".export-preview-viewport")
  const image = preview.getByRole("img", { name: "내보내기 미리보기" })
  const session = await page.context().newCDPSession(page)

  try {
    const restingSurface = await surface.boundingBox()
    const restingImage = await image.boundingBox()
    const restingZoom = await zoom.textContent()
    const restingScroll = await body.evaluate((element) => element.scrollTop)
    assert.ok(restingSurface && restingImage)
    const restingX = restingSurface.x + restingSurface.width / 2
    const restingY = restingSurface.y + restingSurface.height / 2
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: restingX, y: restingY }],
    })
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove", touchPoints: [{ x: restingX + 36, y: restingY - 42 }],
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

    const restingBody = await body.boundingBox()
    assert.ok(restingBody)
    const expandX = restingBody.x + restingBody.width / 2
    const expandY = (restingBody.y + restingSurface.y) / 2
    assert.ok(expandY > restingBody.y && expandY < restingSurface.y)
    assert.equal(await body.evaluate((element, point) =>
      element.contains(document.elementFromPoint(point.x, point.y)), { x: expandX, y: expandY }), true)
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: expandX, y: expandY }],
    })
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x: expandX, y: expandY - 180 * fraction }],
      })
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await sheet.getByRole("button", { name: "내보내기 시트 접기" }).waitFor()
    await page.waitForFunction((element) => element.getBoundingClientRect().height === innerHeight,
      await sheet.elementHandle())
    assert.equal(await zoom.textContent(), restingZoom)
    const fullSurface = await surface.boundingBox()
    const fullImage = await image.boundingBox()
    assert.ok(fullSurface && fullImage)
    assert.ok(Math.abs((fullImage.x - fullSurface.x) - (restingImage.x - restingSurface.x)) <= 1)
    assert.ok(Math.abs((fullImage.y - fullSurface.y) - (restingImage.y - restingSurface.y)) <= 1)
    assert.equal(fullImage.width, restingImage.width)
    assert.equal(fullImage.height, restingImage.height)
    const before = await downloadImage(page)
    assert.match(before.name, /\.nwlee\.png$/)
    assert.equal(before.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
    const dimensions = `${before.bytes.readUInt32BE(16)} × ${before.bytes.readUInt32BE(20)} px`
    assert.equal(dimensions, size)
    assert.equal(before.bytes.length, Number(capacity.match(/[\d,]+/)?.[0].replaceAll(",", "")))
    await page.setViewportSize({ width: 390, height: 540 })
    await page.waitForFunction((element) => element.getBoundingClientRect().height === innerHeight,
      await sheet.elementHandle())
    await scrollSettings(body, "End")
    assert.ok(await body.evaluate((element) => element.scrollTop > 0))
    await scrollSettings(body, "Home")
    const fullSheet = await sheet.boundingBox()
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
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [dragStart] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [dragEnd] })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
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
    for (const radius of [(initialRadius + finalRadius) / 2, finalRadius]) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [
        { id: 0, x: x - radius, y }, { id: 1, x: x + radius, y },
      ] })
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    const expectedZoom = Math.round(initialZoom * (finalRadius / initialRadius))
    await zoom.getByText(`${expectedZoom}%`, { exact: true }).waitFor()
    const enlarged = await image.boundingBox()
    const enlargedZoom = await zoom.textContent()
    assert.ok(enlarged && enlarged.width > original.width)
    assert.equal(await body.evaluate((element) => element.scrollTop), 0)
    assert.equal(await sheet.getByText(/^\d+ × \d+ px$/).textContent(), size)
    assert.equal(await sheet.getByText(/^예상 용량 [\d,]+바이트/).textContent(), capacity)
    assert.equal(await save.isEnabled(), true)

    const after = await downloadImage(page)
    assert.equal(after.name, before.name)
    assert.deepEqual(after.bytes, before.bytes)

    await scrollSettings(body, "Home")
    assert.equal(await zoom.textContent(), enlargedZoom)
    await sheet.getByRole("button", { name: "미리보기 초기화" }).tap()
    assert.deepEqual(await image.boundingBox(), original)
    assert.equal(await zoom.textContent(), "100%")
    assert.deepEqual(await sheet.boundingBox(), fullSheet)
  } finally {
    await session.detach()
  }
})

test("모바일에서 키보드로 미리보기 시점과 내보내기 본문을 각각 움직인다", async (t) => {
  const page = await openEditor(t, { width: 390, height: 540 })
  const { sheet } = await openSheet(page)
  await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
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

test("모바일에서 메모를 입력한 직후 열면 저장된 최신 내용으로 PNG를 내려받는다", async (t) => {
  const page = await openEditor(t, { width: 390, height: 844 })
  const first = await openSheet(page)
  await first.sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
  await first.sheet.getByRole("button", { name: "이미지 저장" }).waitFor({ state: "visible" })
  const baseline = await downloadImage(page)
  await first.sheet.getByRole("button", { name: "이미지 내보내기 닫기" }).tap()
  await first.sheet.waitFor({ state: "hidden" })

  const memo = await openMemo(page)
  await memo.fill("새로 입력한 메모")
  assert.equal(await memo.inputValue(), "새로 입력한 메모")

  const second = await openSheet(page)
  await second.sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
  await second.sheet.getByRole("button", { name: "이미지 저장" }).waitFor({ state: "visible" })
  const latest = await downloadImage(page)
  assert.notDeepEqual(latest.bytes, baseline.bytes)
  assert.equal(latest.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  await page.reload()
  assert.equal(await (await openMemo(page)).inputValue(), "새로 입력한 메모")
})

test("메모에 XML에서 금지하는 제어 문자가 있어도 SVG를 저장하고 원본 메모를 다시 열 수 있다", async (t) => {
  const page = await openEditor(t, { width: 390, height: 844 })
  const memo = await openMemo(page)
  const control = String.fromCodePoint(0x0c)
  const body = `A${control}<&😀`
  await memo.fill(body)
  assert.equal(await memo.inputValue(), body)

  const { sheet } = await openSheet(page)
  await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
  await sheet.getByText("SVG", { exact: true }).tap()
  const svg = await downloadImage(page)
  assert.match(svg.name, /\.nwlee\.svg$/)
  const content = await page.evaluate((source) => {
    const document = new DOMParser().parseFromString(source, "image/svg+xml")
    return { error: document.querySelector("parsererror")?.textContent, body: document.querySelector("text")?.textContent }
  }, svg.bytes.toString())
  assert.equal(content.error, undefined)
  assert.equal(content.body, "A\uFFFD<&😀")

  await page.reload()
  assert.equal(await (await openMemo(page)).inputValue(), body)
})

test("모바일에서 메모 저장이 실패하면 입력을 보존하고 시트를 열지 않으며 재시도할 수 있다", async (t) => {
  const page = await openEditor(t, { width: 390, height: 844 })
  const memo = await openMemo(page)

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
  await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
  const saved = await downloadImage(page)
  assert.equal(saved.bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  await sheet.getByRole("button", { name: "이미지 내보내기 닫기" }).tap()
  await page.reload()
  assert.equal(await (await openMemo(page)).inputValue(), "저장 실패 후 남아야 하는 메모")
})

test("모바일 미리보기는 시트를 다시 열면 배율을 유지하고 다른 탭에서 편집하면 배율과 시점만 초기화한다", async (t) => {
  const page = await openEditor(t, { width: 390, height: 844 })
  const { sheet, address } = await openSheet(page)
  await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
  const size = sheet.getByText(/^\d+ × \d+ px$/)
  const initial = await size.textContent()
  assert.ok(initial)
  const preview = sheet.getByRole("region", { name: "내보내기 미리보기 이동" })
  const image = preview.getByRole("img", { name: "내보내기 미리보기" })
  await preview.press("+")
  const zoom = sheet.getByRole("status", { name: "현재 미리보기 배율" })
  assert.equal(await zoom.textContent(), "125%")
  await sheet.getByRole("button", { name: "이미지 내보내기 닫기" }).tap()
  await sheet.waitFor({ state: "hidden" })
  await openSheet(page)
  await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
  assert.equal(await zoom.textContent(), "125%")

  await preview.press("-")
  await image.waitFor()
  const imageTop = () => image.evaluate((element) =>
    element.getBoundingClientRect().y - (element.closest('[role="region"]')?.getBoundingClientRect().y ?? 0))
  const initialTop = await imageTop()
  const initialWidth = await image.evaluate((element) => (element as HTMLImageElement).naturalWidth)
  await preview.press("ArrowDown")
  assert.ok(await imageTop() < initialTop)
  await preview.press("+")

  const other = await page.context().newPage()
  other.setDefaultTimeout(5000)
  await other.goto(address)
  const bounds = await fitImage(other)
  await other.touchscreen.tap((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2)
  const trigger = other.getByRole("button", { name: "이미지 속성", exact: true })
  await trigger.waitFor({ state: "visible" })
  await trigger.tap()
  const panel = other.getByRole("complementary", { name: "이미지 속성" })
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
  const changed = await downloadImage(page)
  assert.equal(`${changed.bytes.readUInt32BE(16)} × ${changed.bytes.readUInt32BE(20)} px`, await size.textContent())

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
})

test("모바일 시트를 닫아도 캔버스 선택과 터치로 옮긴 시점이 유지된다", async (t) => {
  const page = await openEditor(t, { width: 390, height: 844 })
  const bounds = await fitImage(page)
  await page.touchscreen.tap((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2)
  const properties = page.getByRole("button", { name: "이미지 속성", exact: true })
  await properties.waitFor({ state: "visible" })
  const hand = page.getByLabel("화면 이동", { exact: true })
  await hand.tap()
  const surface = await page.getByRole("region", { name: "캔버스", exact: true }).boundingBox()
  assert.ok(surface)
  const x = surface.x + surface.width / 2
  const y = surface.y + surface.height / 2
  const session = await page.context().newCDPSession(page)
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 24, y }] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 48, y }] })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  } finally {
    await session.detach()
  }
  const moved = await imageBounds(page, bounds.left + 20)
  assert.ok(moved.left > bounds.left + 20)
  const before = await imageBounds(page)
  const { sheet } = await openSheet(page)
  await sheet.getByRole("button", { name: "이미지 내보내기 닫기" }).tap()
  await sheet.waitFor({ state: "hidden" })
  await properties.waitFor()
  await page.getByRole("region", { name: "캔버스", exact: true }).evaluate(() =>
    new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
  assert.deepEqual(await imageBounds(page), before)
  assert.equal(await properties.isVisible(), true)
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
      return { image: pixel(72, 82), transparent: pixel(152, 82), memo: pixel(72, 150), margin: pixel(8, 8) }
    } finally {
      if (!("url" in input)) URL.revokeObjectURL(url)
    }
  }, source)
}

test("모바일 바텀 시트의 PNG SVG JPG 미리보기와 저장 파일에 불투명도와 메모 색상을 반영한다", async (t) => {
  const page = await openEditor(t, { width: 390, height: 844 }, undefined, true)
  const bounds = await fitImage(page)
  await page.touchscreen.tap((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2)
  await page.getByRole("button", { name: "이미지 속성", exact: true }).tap()
  const panel = page.getByRole("complementary", { name: "이미지 속성" })
  const opacity = panel.getByLabel("불투명도 (%)", { exact: true })
  await opacity.fill("40")
  await opacity.press("Enter")
  await panel.getByRole("tab", { name: "메모", exact: true }).tap()
  await panel.getByRole("button", { name: "메모 배경색", exact: true }).tap()
  const code = page.getByRole("dialog", { name: "메모 배경색", exact: true })
    .getByRole("textbox", { name: "색 코드", exact: true })
  await code.fill("#2A6BCD")
  await code.press("Tab")
  await page.keyboard.press("Escape")

  const { sheet } = await openSheet(page)
  await sheet.getByRole("button", { name: "내보내기 시트 전체 화면으로 펼치기" }).tap()
  const formats = sheet.getByRole("radiogroup", { name: "파일 형식" })
  const preview = sheet.getByRole("img", { name: "내보내기 미리보기", exact: true })
  await preview.waitFor({ state: "visible" })
  for (const format of ["PNG", "SVG", "JPG"] as const) {
    const previous = await preview.getAttribute("src")
    await formats.getByText(format, { exact: true }).tap()
    if (format !== "PNG") {
      await page.waitForFunction((oldSource) => {
        const image = document.querySelector<HTMLImageElement>('img[alt="내보내기 미리보기"]')
        return image?.complete && image.src !== oldSource
      }, previous)
    }
    const url = await preview.getAttribute("src")
    assert.ok(url)
    const shown = await sampleAppearance(page, { url })
    const downloaded = await downloadImage(page)
    assert.match(downloaded.name, new RegExp(`\\.nwlee\\.${format.toLowerCase()}$`))
    const mimeType = format === "JPG" ? "image/jpeg" : format === "SVG" ? "image/svg+xml" : "image/png"
    const saved = await sampleAppearance(page, { bytes: Array.from(downloaded.bytes), mimeType })
    for (const sample of [shown, saved]) {
      const tolerance = format === "JPG" ? 8 : 2
      const expectedImage = format === "JPG" ? [241, 165, 169, 255] : [220, 30, 40, 102]
      const expectedEmpty = format === "JPG" ? [255, 255, 255, 255] : [0, 0, 0, 0]
      for (const [actual, expected] of [
        [sample.image, expectedImage], [sample.transparent, expectedEmpty],
        [sample.memo, [42, 107, 205, 255]], [sample.margin, expectedEmpty],
      ]) {
        for (let channel = 0; channel < 4; channel++) {
          assert.ok(Math.abs(actual[channel] - expected[channel]) <= tolerance,
            `${format} channel ${channel}: expected ${expected[channel]}, received ${actual[channel]}`)
        }
      }
    }
  }
})
