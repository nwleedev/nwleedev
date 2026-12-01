import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { BlobReader, TextWriter, ZipReader } from "@zip.js/zip.js"
import { chromium, type Page } from "playwright"

const original = { width: 320, height: 240 }
const color = [18, 131, 41] as const
const origin = "http://127.0.0.1:5173"
const temporaryRoot = new URL("../../../../temps/", import.meta.url)

async function upload(page: Page) {
  const png = await page.evaluate(({ original, color }) => {
    const sample = document.createElement("canvas")
    Object.assign(sample, original)
    const context = sample.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    context.fillStyle = `rgb(${color.join(", ")})`
    context.fillRect(0, 0, sample.width, sample.height)
    return sample.toDataURL().split(",")[1]
  }, { original, color })
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "이미지 추가", exact: true }).click()
  await (await chooser).setFiles({
    name: "resize.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  })
}

async function renderedObject(page: Page) {
  return page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas:visible").evaluate(async (node, color) => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    if (!(node instanceof HTMLCanvasElement)) throw new Error("Canvas is unavailable")
    const context = node.getContext("2d")
    if (!context) throw new Error("Canvas 2D is unavailable")
    const { width, height } = node
    const { data } = context.getImageData(0, 0, width, height)
    const rect = node.getBoundingClientRect()
    let left = width
    let right = 0
    let top = height
    let bottom = 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4
        if (!color.every((value, channel) => data[index + channel] === value)) continue
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    if (left >= right || top >= bottom) throw new Error("Uploaded image has not been drawn")
    const middle = Math.round((left + right) / 2)
    let memoBottom = bottom
    while (memoBottom + 1 < height && data[((memoBottom + 1) * width + middle) * 4 + 3] > 0) memoBottom++
    return {
      left: left + rect.left,
      right: right + rect.left,
      top: top + rect.top,
      bottom: bottom + rect.top,
      memoBottom: memoBottom + rect.top,
    }
  }, color)
}

async function fittedObject(page: Page) {
  const fit = page.getByRole("button", { name: "전체 보기", exact: true })
  await page.waitForFunction((target) => {
    const node = document.querySelector('[role="region"][aria-label="캔버스"] canvas')
    if (!(node instanceof HTMLCanvasElement)) return false
    const context = node.getContext("2d")
    if (!context) return false
    const { data } = context.getImageData(0, 0, node.width, node.height)
    for (let index = 0; index < data.length; index += 4) {
      if (target.every((value, channel) => data[index + channel] === value)) return true
    }
    return false
  }, color)
  await fit.click()
  return renderedObject(page)
}

async function waitForSelection(page: Page, selected: boolean) {
  await page.waitForFunction((expected) => {
    const node = document.querySelector('[role="region"][aria-label="캔버스"] canvas')
    if (!(node instanceof HTMLCanvasElement)) return false
    const context = node.getContext("2d")
    if (!context) return false
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()
    const sample = document.createElement("canvas")
    sample.width = 1
    sample.height = 1
    const sampleContext = sample.getContext("2d")
    if (!sampleContext) return false
    sampleContext.fillStyle = accent
    sampleContext.fillRect(0, 0, 1, 1)
    const target = sampleContext.getImageData(0, 0, 1, 1).data
    const { data } = context.getImageData(0, 0, node.width, node.height)
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] === target[0] && data[index + 1] === target[1] && data[index + 2] === target[2]) return expected
    }
    return !expected
  }, selected)
}

async function drag(page: Page, x: number, y: number, dx: number, dy: number, cancel = false) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 10 })
  const during = await renderedObject(page)
  if (cancel) {
    await page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas:visible").evaluate((node) => {
      node.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 1, pointerType: "mouse" }))
    })
  }
  await page.mouse.up()
  return during
}

async function launchResizeContext(t: TestContext, touch = false) {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-resize-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  return chromium.launchPersistentContext(profile, {
    viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    hasTouch: touch,
    deviceScaleFactor: 1,
  })
}

async function createResizeProject(page: Page) {
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
  await page.waitForURL("**/projects/*")
  await upload(page)
}

async function downloadProject(page: Page) {
  const fileMenu = page.getByRole("button", { name: "파일 메뉴", exact: true })
  const mobile = await fileMenu.isVisible()
  if (mobile) await fileMenu.click()
  const save = page.getByRole(mobile ? "menuitem" : "button", { name: "편집용 ZIP 저장", exact: true })
  const [download] = await Promise.all([page.waitForEvent("download"), save.click()])
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
  return { name: download.suggestedFilename(), bytes: Buffer.concat(chunks) }
}

async function savedGeometry(page: Page) {
  const { bytes } = await downloadProject(page)
  const archive = new ZipReader(new BlobReader(new Blob([new Uint8Array(bytes)])))
  try {
    const entries = await archive.getEntries()
    const manifest = entries.find((entry) => entry.filename === "manifest.json")
    assert.ok(manifest && !manifest.directory)
    const parsed: unknown = JSON.parse(await manifest.getData(new TextWriter()))
    assert.ok(parsed && typeof parsed === "object" && "placements" in parsed && "memos" in parsed)
    return { placements: parsed.placements, memos: parsed.memos }
  } finally {
    await archive.close()
  }
}

test("resize handles keep the last preview outside the square and discard cancelled changes", async (t) => {
  const context = await launchResizeContext(t)
  try {
    const page = context.pages()[0]
    await createResizeProject(page)

    let start = await fittedObject(page)
    await waitForSelection(page, true)
    for (let attempt = 0; attempt < 4; attempt++) {
      await page.mouse.click(start.left - 20, (start.top + start.bottom) / 2)
      await waitForSelection(page, false)
      start = await renderedObject(page)
      await page.mouse.click((start.left + start.right) / 2, (start.top + start.bottom) / 2)
      await waitForSelection(page, true)
      start = await renderedObject(page)
    }

    const edge = await drag(page, start.right + 1, (start.top + start.bottom) / 2, 64, 25)
    assert.ok(edge.right - edge.left > start.right - start.left)
    assert.deepEqual(await renderedObject(page), edge)

    const corner = await drag(page, edge.right + 1, edge.top - 1, 44, -35)
    assert.ok(corner.right - corner.left > edge.right - edge.left)
    assert.ok(corner.top < edge.top)
    assert.deepEqual(await renderedObject(page), corner)

    const memo = await drag(page, (corner.left + corner.right) / 2, corner.memoBottom - 4, 30, 48)
    assert.ok(memo.memoBottom > corner.memoBottom)
    assert.equal(memo.bottom, corner.bottom)
    assert.deepEqual(await renderedObject(page), memo)

    const cancelled = await drag(page, memo.right + 1, (memo.top + memo.bottom) / 2, 60, 25, true)
    assert.ok(cancelled.right - cancelled.left > memo.right - memo.left)
    assert.deepEqual(await renderedObject(page), memo)

    await page.reload()
    const saved = await fittedObject(page)
    await page.mouse.click((saved.left + saved.right) / 2, (saved.top + saved.bottom) / 2)
    const restored = await renderedObject(page)
    assert.ok(Math.abs((restored.right - restored.left) - (memo.right - memo.left)) <= 2)
    assert.ok(Math.abs((restored.bottom - restored.top) - (memo.bottom - memo.top)) <= 2)
    assert.ok(Math.abs((restored.memoBottom - restored.bottom) - (memo.memoBottom - memo.bottom)) <= 2)

    const originalProject = page.url()
    const { name, bytes } = await downloadProject(page)

    await page.getByRole("link", { name: "프로젝트 목록" }).click()
    await page.waitForURL(origin + "/")
    const chooser = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).click()
    await (await chooser).setFiles({ name, mimeType: "application/zip", buffer: bytes })
    await page.getByRole("dialog", { name: "프로젝트 불러오기" }).getByRole("button", { name: "불러오기", exact: true }).click()
    await page.waitForURL("**/projects/*")
    assert.notEqual(page.url(), originalProject)

    const fittedImport = await fittedObject(page)
    await page.mouse.click((fittedImport.left + fittedImport.right) / 2, (fittedImport.top + fittedImport.bottom) / 2)
    const imported = await renderedObject(page)
    assert.ok(Math.abs((imported.right - imported.left) - (restored.right - restored.left)) <= 2)
    assert.ok(Math.abs((imported.bottom - imported.top) - (restored.bottom - restored.top)) <= 2)
    assert.ok(Math.abs((imported.memoBottom - imported.bottom) - (restored.memoBottom - restored.bottom)) <= 2, JSON.stringify({ imported, restored }))
  } finally {
    await context.close()
  }
})

test("모바일에서 이미지 조절 도중 핀치로 전환하면 캔버스만 확대하고 배치는 저장하지 않는다", async (t) => {
  const context = await launchResizeContext(t, true)
  try {
    const page = context.pages()[0]
    await createResizeProject(page)
    const originalFrame = await fittedObject(page)
    await waitForSelection(page, true)
    const session = await context.newCDPSession(page)
    const centerX = Math.round((originalFrame.left + originalFrame.right) / 2)
    const centerY = Math.round((originalFrame.top + originalFrame.bottom) / 2)
    const left = { id: 1, x: centerX - 70, y: centerY }
    const right = { id: 2, x: centerX + 70, y: centerY }
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [left, right] })
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ ...left, x: left.x + 20 }, { ...right, x: right.x - 20 }],
    })
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    const image = await renderedObject(page)
    const saved = await savedGeometry(page)
    const beforeWidth = image.right - image.left
    assert.ok(beforeWidth < originalFrame.right - originalFrame.left)
    const x = image.right + 1
    const y = Math.round((image.top + image.bottom) / 2)
    const first = { x, y, id: 1 }
    const dragged = { ...first, x: x + 24 }
    const second = { x: x - 72, y, id: 2 }
    try {
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [first] })
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...first, x: x + 10 }] })
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [dragged] })
      const preview = await renderedObject(page)
      assert.ok(preview.right > image.right + 15)

      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [dragged, second] })
      const spread = [{ ...dragged, x: dragged.x + 8 }, { ...second, x: second.x - 30 }]
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: spread })
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    } finally {
      await session.detach()
    }
    const enlarged = await renderedObject(page)
    assert.ok(enlarged.right - enlarged.left > beforeWidth)
    await waitForSelection(page, true)
    assert.deepEqual(await savedGeometry(page), saved)
    assert.deepEqual(await fittedObject(page), originalFrame)

    await page.reload()
    await fittedObject(page)
    assert.deepEqual(await savedGeometry(page), saved)
  } finally {
    await context.close()
  }
})

test("캔버스에서 크기 저장이 실패하면 닫힌 속성 패널 밖에서 알리고 다시 조절한 값을 내보낸다", async (t) => {
  const context = await launchResizeContext(t)
  try {
    const page = context.pages()[0]
    await createResizeProject(page)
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
    const resize = () => drag(page, start.right + 1, (start.top + start.bottom) / 2, 32, 0)
    try {
      const preview = await resize()
      assert.ok(preview.right > start.right)
      assert.equal(await page.getByRole("complementary", { name: "이미지 속성" }).isVisible(), false)
      await failure.waitFor()
      assert.deepEqual(await renderedObject(page), start)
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
    const chunks: Buffer[] = []
    for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
    const png = Buffer.concat(chunks)
    const width = original.width + 32
    assert.equal(png.readUInt32BE(16), width + 64)
    await panel.getByRole("button", { name: "이미지 내보내기 닫기" }).click()
    await failure.waitFor({ state: "hidden" })
    const { placements, memos } = await savedGeometry(page)
    assert.deepEqual(memos, baseline.memos)
    assert.ok(Array.isArray(placements))
    assert.equal(placements[0].width, width)
  } finally {
    await context.close()
  }
})

test("메모의 조절점은 네 부착 방향에서 끌어 바꾼 두께만 저장한다", async (t) => {
  const context = await launchResizeContext(t)
  try {
    const page = context.pages()[0]
    await createResizeProject(page)
    await fittedObject(page)
    const baseline = await savedGeometry(page)
    assert.ok(Array.isArray(baseline.memos) && baseline.memos.length === 1)
    const initialMemo: unknown = baseline.memos[0]
    assert.ok(initialMemo && typeof initialMemo === "object")
    assert.ok("width" in initialMemo && typeof initialMemo.width === "number")
    assert.ok("height" in initialMemo && typeof initialMemo.height === "number")
    const memoSize = { width: initialMemo.width, height: initialMemo.height }
    const imageGeometry = (placements: unknown) => {
      assert.ok(Array.isArray(placements) && placements.length === 1)
      const { x, y, width, height } = placements[0]
      return { x, y, width, height }
    }
    const initialImage = imageGeometry(baseline.placements)
    const inspector = page.getByRole("complementary", { name: "이미지 속성" })
    const distance = 32

    for (const side of ["right", "bottom", "left", "top"] as const) {
      const photo = await fittedObject(page)
      const middleX = (photo.left + photo.right) / 2
      const middleY = (photo.top + photo.bottom) / 2
      await page.mouse.dblclick(middleX, middleY)
      const label = { right: "오른쪽", bottom: "아래", left: "왼쪽", top: "위" }[side]
      const direction = inspector.getByRole("radio", { name: label, exact: true })
      await direction.press("Space")
      await inspector.getByRole("radio", { name: label, exact: true, checked: true }).waitFor()
      await inspector.getByRole("button", { name: "이미지 속성 닫기" }).click()

      const image = await fittedObject(page)
      assert.equal(await page.getByLabel("확대율", { exact: true }).textContent(), "100%")
      const x = (image.left + image.right) / 2
      const y = (image.top + image.bottom) / 2
      const handles = {
        right: [image.right + 1 + memoSize.width, y, distance, 18],
        bottom: [x, image.bottom + 1 + memoSize.height, 18, distance],
        left: [image.left - memoSize.width, y, -distance, 18],
        top: [x, image.top - memoSize.height, 18, -distance],
      } as const
      const [handleX, handleY, dx, dy] = handles[side]
      const preview = await drag(page, handleX, handleY, dx, dy)
      assert.equal(preview.left, image.left)
      assert.equal(preview.right, image.right)
      assert.equal(preview.top, image.top)
      assert.equal(preview.bottom, image.bottom)

      const dimension = side === "left" || side === "right" ? "width" : "height"
      memoSize[dimension] += distance
      const saved = await savedGeometry(page)
      assert.deepEqual(imageGeometry(saved.placements), initialImage)
      assert.deepEqual(saved.memos, [{ ...initialMemo, ...memoSize, side }])
    }

    await page.reload()
    const restored = await savedGeometry(page)
    assert.deepEqual(imageGeometry(restored.placements), initialImage)
    assert.deepEqual(restored.memos, [{ ...initialMemo, ...memoSize, side: "top" }])
  } finally {
    await context.close()
  }
})

test("메모 글자 크기는 Enter와 Tab으로 확정한 범위 내 값을 편집과 ZIP에 반영한다", async (t) => {
  const context = await launchResizeContext(t)
  try {
    const page = context.pages()[0]
    await createResizeProject(page)
    const photo = await fittedObject(page)
    const center = (photo.left + photo.right) / 2
    await page.mouse.dblclick(center, (photo.top + photo.bottom) / 2)
    const panel = page.getByRole("complementary", { name: "이미지 속성", exact: true })
    const input = panel.getByRole("textbox", { name: "글자 크기 (px)", exact: true })
    assert.equal(await input.inputValue(), "16")

    for (const { value, key, expected } of [
      { value: "8", key: "Enter", expected: 12 },
      { value: "12", key: "ArrowUp", expected: 13 },
      { value: "57", key: "Tab", expected: 48 },
    ]) {
      await input.fill(value)
      await input.press(key)
      const stored = await savedGeometry(page)
      assert.ok(Array.isArray(stored.memos) && stored.memos.length === 1)
      assert.equal(stored.memos[0].fontSize, expected)
      assert.equal(await input.inputValue(), String(expected))
    }

    await panel.getByRole("button", { name: "이미지 속성 닫기", exact: true }).click()
    const fitted = await fittedObject(page)
    await page.mouse.dblclick((fitted.left + fitted.right) / 2, fitted.bottom + 24)
    const memo = page.getByRole("textbox", { name: "메모", exact: true })
    assert.equal(await memo.evaluate((field) => getComputedStyle(field).fontSize), "48px")
  } finally {
    await context.close()
  }
})

test("free resizing the right edge preserves a height edit saved from another tab", async (t) => {
  const context = await launchResizeContext(t)
  try {
    const page = context.pages()[0]
    await createResizeProject(page)
    const inspector = page.getByRole("complementary", { name: "이미지 속성" })
    const first = await fittedObject(page)
    await page.mouse.dblclick((first.left + first.right) / 2, (first.top + first.bottom) / 2)
    await inspector.getByRole("radio", { name: "비율 유지", exact: true }).press("ArrowRight")
    await inspector.getByRole("radio", { name: "비율 유지하지 않음", exact: true, checked: true }).waitFor()

    const secondTab = await context.newPage()
    secondTab.setDefaultTimeout(5000)
    await secondTab.goto(page.url())
    const second = await fittedObject(secondTab)
    await secondTab.mouse.dblclick((second.left + second.right) / 2, (second.top + second.bottom) / 2)
    const remoteInspector = secondTab.getByRole("complementary", { name: "이미지 속성" })
    await remoteInspector.getByRole("radio", { name: "비율 유지하지 않음", exact: true, checked: true }).waitFor()

    const dragDistance = 64
    const updatedHeight = original.height + 70
    const endWidth = original.width + dragDistance
    const edgeX = first.right + 1
    const edgeY = (first.top + first.bottom) / 2
    await page.mouse.move(edgeX, edgeY)
    await page.mouse.down()
    await page.mouse.move(edgeX + dragDistance, edgeY, { steps: 6 })
    const resized = await renderedObject(page)
    assert.ok(resized.right - resized.left > first.right - first.left)

    const height = remoteInspector.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })
    await height.fill(String(updatedHeight))
    await height.press("Enter")
    await inspector.getByText(`현재 ${original.width} × ${updatedHeight} px`, { exact: true }).waitFor()
    await page.mouse.up()

    const expectedDimensions = `현재 ${endWidth} × ${updatedHeight} px`
    const width = remoteInspector.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })
    await inspector.getByText(expectedDimensions, { exact: true }).waitFor()
    await remoteInspector.getByText(expectedDimensions, { exact: true }).waitFor()
    assert.equal(await width.inputValue(), String(endWidth))
    assert.equal(await height.inputValue(), String(updatedHeight))

    await page.reload()
    const saved = await fittedObject(page)
    await page.mouse.dblclick((saved.left + saved.right) / 2, (saved.top + saved.bottom) / 2)
    await inspector.getByText(expectedDimensions, { exact: true }).waitFor()
  } finally {
    await context.close()
  }
})
