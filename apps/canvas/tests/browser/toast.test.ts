import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { chromium, type Locator, type Page } from "playwright"

const origin = "http://127.0.0.1:5173"
const downloadNotice = "편집용 ZIP 다운로드를 요청했습니다."

async function openEditor(t: TestContext, mobile = false) {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const context = await browser.newContext({ viewport, hasTouch: mobile, acceptDownloads: true })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  const create = page.getByRole("button", { name: "새 프로젝트", exact: true })
  if (mobile) await create.tap()
  else await create.click()
  await page.waitForURL("**/projects/*")
  return page
}

async function saveArchive(page: Page, compact = false) {
  const fileMenu = page.getByRole("button", { name: "파일 메뉴", exact: true })
  if (compact) await fileMenu.tap()
  const save = page.getByRole(compact ? "menuitem" : "button", { name: "편집용 ZIP 저장", exact: true })
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    compact ? save.tap() : save.click(),
  ])
  assert.match(download.suggestedFilename(), /\.nwlee\.zip$/)
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
  assert.deepEqual([...Buffer.concat(chunks).subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04])
}

async function canFocusControl(control: Locator) {
  return control.evaluate(async (element) => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    element.focus()
    return document.activeElement === element
  })
}

async function toastBounds(message: Locator, close: Locator) {
  return close.evaluate((button, content) => {
    let card = button.parentElement
    while (card && !card.contains(content)) card = card.parentElement
    if (!card) throw new Error("The message and close action are missing their shared toast.")
    const { top, right, bottom, left } = card.getBoundingClientRect()
    return { top, right, bottom, left }
  }, await message.elementHandle())
}

test("ZIP 다운로드 후 알림을 클릭과 키보드로 닫아도 파일을 저장할 수 있다", async (t) => {
  const page = await openEditor(t)
  const toast = page.getByRole("status").filter({ hasText: downloadNotice })
  const close = page.getByRole("button", { name: "알림 닫기", exact: true })
  const toolbar = page.getByRole("group", { name: "파일 작업", exact: true })
  const toolbarBefore = await toolbar.boundingBox()
  assert.ok(toolbarBefore)

  await saveArchive(page)
  await toast.waitFor({ state: "visible" })
  await (await toast.elementHandle()).waitForElementState("stable")
  const firstPosition = await toastBounds(toast, close)
  assert.deepEqual(await toolbar.boundingBox(), toolbarBefore)
  assert.ok(firstPosition.top > toolbarBefore.y + toolbarBefore.height)
  assert.ok(Math.abs(firstPosition.right - (toolbarBefore.x + toolbarBefore.width)) <= 1)
  assert.equal(await toast.count(), 1)
  await close.click()
  await toast.waitFor({ state: "hidden" })

  await saveArchive(page)
  await toast.waitFor({ state: "visible" })
  assert.equal(await toast.count(), 1)
  await close.focus()
  await page.keyboard.press("Enter")
  await toast.waitFor({ state: "hidden" })
})

test("데스크톱에서 ZIP 다운로드 알림을 오른쪽으로 절반 넘게 밀면 닫힌다", async (t) => {
  const page = await openEditor(t)
  const toast = page.getByRole("status").filter({ hasText: downloadNotice })
  const close = page.getByRole("button", { name: "알림 닫기", exact: true })
  const archive = page.getByRole("button", { name: "편집용 ZIP 저장", exact: true })
  await saveArchive(page)
  await toast.waitFor({ state: "visible" })
  const message = await toast.elementHandle()
  await message.waitForElementState("stable")
  const [box, closeBox] = await Promise.all([toast.boundingBox(), close.boundingBox()])
  assert.ok(box && closeBox)

  const startX = box.x + box.width * 0.35
  const startY = box.y + box.height / 2
  const visibleWidth = closeBox.x + closeBox.width - box.x
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX - visibleWidth * 0.35, startY, { steps: 6 })
  await page.mouse.up()
  await page.waitForFunction(({ element, x }) => Math.abs(element.getBoundingClientRect().x - x) <= 1,
    { element: message, x: box.x })

  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + visibleWidth * 0.65, startY, { steps: 6 })
  assert.equal(await canFocusControl(archive), false)
  await page.mouse.up()
  await toast.waitFor({ state: "hidden", timeout: 1000 })
  assert.equal(await canFocusControl(archive), true)
})

test("내보내기 패널이 ZIP 알림을 가려도 처음 표시한 시점부터 4초에 알림이 만료된다", async (t) => {
  const page = await openEditor(t)
  const png = await page.evaluate(() => document.createElement("canvas").toDataURL("image/png").split(",")[1])
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "이미지 추가", exact: true }).click()
  await (await chooser).setFiles({ name: "reference.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") })
  const open = page.getByRole("button", { name: "이미지 내보내기", exact: true }).and(page.locator(":enabled"))
  await open.waitFor()
  await page.clock.install()

  await saveArchive(page)
  const toast = page.getByRole("status", { includeHidden: true }).filter({ hasText: downloadNotice })
  await toast.waitFor()
  await open.click()
  const dialog = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  await dialog.waitFor()
  await page.clock.runFor(3_000)
  assert.equal(await toast.count(), 1)
  await page.clock.runFor(1_000)
  await toast.waitFor({ state: "detached" })
  await dialog.getByRole("button", { name: "이미지 내보내기 닫기", exact: true }).click()
  await dialog.waitFor({ state: "hidden" })
  assert.equal(await toast.count(), 0)
})

test("모바일에서 ZIP 알림의 터치를 취소하면 복귀하고 위아래 스와이프로 닫을 수 있다", async (t) => {
  const page = await openEditor(t, true)
  const toast = page.getByRole("status").filter({ hasText: downloadNotice })
  const close = page.getByRole("button", { name: "알림 닫기", exact: true })
  const addImage = page.getByRole("button", { name: "이미지 추가", exact: true })
  const session = await page.context().newCDPSession(page)
  t.after(async () => {
    if (!page.isClosed()) await session.detach()
  })

  await saveArchive(page, true)
  const first = await toast.elementHandle()
  await first.waitForElementState("stable")
  const card = await toastBounds(toast, close)
  const upload = await addImage.boundingBox()
  const viewport = page.viewportSize()
  assert.ok(upload && viewport)
  assert.ok(card.bottom < upload.y)
  assert.ok(Math.abs((card.left + card.right) / 2 - viewport.width / 2) <= 1)
  const firstBox = await toast.boundingBox()
  assert.ok(firstBox)
  const firstPoint = { x: firstBox.x + firstBox.width / 3, y: firstBox.y + firstBox.height / 2 }
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [firstPoint] })
  await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...firstPoint, y: firstPoint.y - 18 }] })
  await session.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] })
  await page.waitForFunction(({ element, y }) => Math.abs(element.getBoundingClientRect().y - y) <= 1,
    { element: first, y: firstBox.y })

  for (const direction of [1, -1]) {
    if (direction === -1) await saveArchive(page, true)
    const message = await toast.elementHandle()
    await message.waitForElementState("stable")
    const [box, closeBox] = await Promise.all([toast.boundingBox(), close.boundingBox()])
    assert.ok(box && closeBox)
    const point = { x: box.x + box.width / 3, y: box.y + box.height / 2 }
    const travel = Math.max(box.height, closeBox.height) * direction
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] })
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...point, y: point.y + travel * fraction }] })
    }
    if (direction === 1) assert.equal(await canFocusControl(addImage), false)
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await toast.waitFor({ state: "hidden", timeout: 1000 })
    assert.equal(await canFocusControl(addImage), true)
  }
})
