import assert from "node:assert/strict"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../../support/playwright/fixtures.ts"
import { openNewEditor } from "../../support/playwright/controls.ts"
import { saveArchiveZip } from "../../support/playwright/downloads.ts"
import { uploadImagesViaChooser } from "../../support/playwright/image-assets.ts"
import { paintedFrame, waitForStableBox } from "../../support/playwright/timing.ts"

const downloadNotice = "편집용 ZIP 다운로드를 요청했습니다."

async function canFocusControl(control: Locator) {
  await paintedFrame(control.page())
  return control.evaluate((element) => {
    element.focus()
    return document.activeElement === element
  })
}

async function toastBounds(page: Page) {
  const box = await page.getByRole("region", { name: "알림", exact: true }).boundingBox()
  assert.ok(box)
  return {
    top: box.y,
    right: box.x + box.width,
    bottom: box.y + box.height,
    left: box.x,
  }
}

test("ZIP 다운로드 후 알림을 클릭과 키보드로 닫아도 파일을 저장할 수 있다", async ({ openContext }) => {
  const { page } = await openNewEditor(openContext)
  const toast = page.getByRole("status").filter({ hasText: downloadNotice })
  const close = page.getByRole("button", { name: "알림 닫기", exact: true })
  const toolbar = page.getByRole("group", { name: "파일 작업", exact: true })
  const toolbarBefore = await toolbar.boundingBox()
  assert.ok(toolbarBefore)

  await saveArchiveZip(page)
  await waitForStableBox(toast)
  const firstPosition = await toastBounds(page)
  assert.deepEqual(await toolbar.boundingBox(), toolbarBefore)
  assert.ok(firstPosition.top > toolbarBefore.y + toolbarBefore.height)
  assert.ok(Math.abs(firstPosition.right - (toolbarBefore.x + toolbarBefore.width)) <= 1)
  assert.equal(await toast.count(), 1)
  await close.click()
  await toast.waitFor({ state: "hidden" })

  await saveArchiveZip(page)
  await toast.waitFor({ state: "visible" })
  assert.equal(await toast.count(), 1)
  await close.focus()
  await page.keyboard.press("Enter")
  await toast.waitFor({ state: "hidden" })
})

test("데스크톱에서 ZIP 다운로드 알림을 오른쪽으로 절반 넘게 밀면 닫힌다", async ({ openContext }) => {
  const { page } = await openNewEditor(openContext)
  const toast = page.getByRole("status").filter({ hasText: downloadNotice })
  const close = page.getByRole("button", { name: "알림 닫기", exact: true })
  const archive = page.getByRole("button", { name: "편집용 ZIP 저장", exact: true })
  await saveArchiveZip(page)
  const box = await waitForStableBox(toast)
  const closeBox = await close.boundingBox()
  assert.ok(closeBox)

  const startX = box.x + box.width * 0.35
  const startY = box.y + box.height / 2
  const visibleWidth = closeBox.x + closeBox.width - box.x
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX - visibleWidth * 0.35, startY, { steps: 6 })
  await page.mouse.up()
  await expect.poll(
    async () => Math.abs(((await toast.boundingBox())?.x ?? Number.POSITIVE_INFINITY) - box.x),
  ).toBeLessThanOrEqual(1)

  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + visibleWidth * 0.65, startY, { steps: 6 })
  assert.equal(await canFocusControl(archive), false)
  await page.mouse.up()
  await toast.waitFor({ state: "hidden", timeout: 1000 })
  assert.equal(await canFocusControl(archive), true)
})

test("내보내기 패널이 ZIP 알림을 가려도 처음 표시한 시점부터 4초에 알림이 만료된다", async ({ openContext }) => {
  const { page } = await openNewEditor(openContext)
  await uploadImagesViaChooser(page, [{ name: "reference.png", color: [0, 0, 0] }])
  const open = page.getByRole("button", { name: "이미지 내보내기", exact: true }).and(page.locator(":enabled"))
  await open.waitFor()
  await page.clock.install()

  await saveArchiveZip(page)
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

test("모바일에서 ZIP 알림의 터치를 취소하면 복귀하고 위아래 스와이프로 닫을 수 있다", async ({ openContext }) => {
  const { page } = await openNewEditor(openContext, { mobile: true })
  const toast = page.getByRole("status").filter({ hasText: downloadNotice })
  const close = page.getByRole("button", { name: "알림 닫기", exact: true })
  const addImage = page.getByRole("button", { name: "이미지 추가", exact: true })
  const session = await page.context().newCDPSession(page)

  try {
    await saveArchiveZip(page, { compact: true })
    const firstBox = await waitForStableBox(toast)
    const card = await toastBounds(page)
    const upload = await addImage.boundingBox()
    const viewport = page.viewportSize()
    assert.ok(upload && viewport)
    assert.ok(card.bottom < upload.y)
    assert.ok(Math.abs((card.left + card.right) / 2 - viewport.width / 2) <= 1)
    const firstPoint = { x: firstBox.x + firstBox.width / 3, y: firstBox.y + firstBox.height / 2 }
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [firstPoint] })
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...firstPoint, y: firstPoint.y - 18 }] })
    await session.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] })
    await expect.poll(
      async () => Math.abs(((await toast.boundingBox())?.y ?? Number.POSITIVE_INFINITY) - firstBox.y),
    ).toBeLessThanOrEqual(1)

    for (const direction of [1, -1]) {
      if (direction === -1) await saveArchiveZip(page, { compact: true })
      const box = await waitForStableBox(toast)
      const closeBox = await close.boundingBox()
      assert.ok(closeBox)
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
  } finally {
    await session.detach()
  }
})

test("모션 감소 환경과 연속 알림 요청에서도 단일 알림을 유지하고 즉시 닫힌다", async ({ openContext }) => {
  const { page } = await openNewEditor(openContext, { reducedMotion: "reduce", acceptDownloads: true })
  const toast = page.getByRole("status").filter({ hasText: downloadNotice })
  const close = page.getByRole("button", { name: "알림 닫기", exact: true })

  await saveArchiveZip(page)
  await toast.waitFor({ state: "visible" })
  await saveArchiveZip(page)
  await toast.waitFor({ state: "visible" })
  assert.equal(await toast.count(), 1)

  await close.click()
  await toast.waitFor({ state: "hidden", timeout: 500 })
})
