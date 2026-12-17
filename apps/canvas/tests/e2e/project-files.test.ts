import type { Page } from "@playwright/test"
import { findCanvasColorCenter } from "../support/playwright/canvas-probe.ts"
import { fillHexColor, fitCanvasView } from "../support/playwright/controls.ts"
import { isPngHeader, readDownloadBytes, readZipManifest, saveArchiveZip } from "../support/playwright/downloads.ts"
import { e2eTest as test, expect } from "../support/playwright/fixtures.ts"
import { uploadImagesViaChooser } from "../support/playwright/image-assets.ts"
import { paintedFrame } from "../support/playwright/timing.ts"

const imageSize = { width: 120, height: 72 }
const exportPadding = 32
const photoColor = [195, 64, 87] as const
const memoColor = [255, 255, 255] as const

type ArchivedManifest = {
  version: number
  placements: { label?: string; border?: { enabled: boolean; width: number; color: string } }[]
  memos: { body: string }[]
}

async function uploadImage(page: Page) {
  await uploadImagesViaChooser(page, [
    { name: "photo.png", color: photoColor, width: imageSize.width, height: imageSize.height },
  ])
}

async function exportPng(page: Page) {
  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const save = panel.getByRole("button", { name: "이미지 저장", exact: true })
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    save.click(),
  ])
  expect(download.suggestedFilename()).toMatch(/\.png$/)
  const bytes = await readDownloadBytes(download)
  expect(isPngHeader(bytes)).toBe(true)
  await panel.getByRole("button", { name: "이미지 내보내기 닫기", exact: true }).click()
  await expect(panel).toBeHidden()
  return bytes
}

test("편집 주소를 다시 열 수 있고 ZIP v3에서 복원한 프로젝트의 라벨, 테두리, 독립 메모와 PNG가 일치한다", async ({ page, context }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
  await expect(page).toHaveURL(/\/projects\/.+/)
  const originalUrl = page.url()
  await uploadImage(page)
  await expect(page.getByRole("button", { name: "이미지 내보내기", exact: true })).toBeEnabled()

  const imageTray = page.getByRole("toolbar", { name: "이미지 도구", exact: true })
  await expect(imageTray).toBeVisible()
  await imageTray.getByRole("button", { name: "상세", exact: true }).click()
  const imageDetail = page.getByRole("complementary", { name: "이미지 상세", exact: true })
  await expect(imageDetail).toBeVisible()
  const labelInput = imageDetail.getByRole("textbox", { name: "이미지 라벨", exact: true })
  await labelInput.fill("기준")
  await labelInput.press("Enter")
  const borderWidthInput = imageDetail.getByRole("spinbutton", { name: "테두리 굵기", exact: true })
  await borderWidthInput.fill("4")
  await borderWidthInput.press("Enter")
  await imageDetail.getByRole("button", { name: "테두리 색상", exact: true }).click()
  const colorDialog = page.getByRole("dialog", { name: "테두리 색상", exact: true })
  await expect(colorDialog).toBeVisible()
  const hexInput = colorDialog.getByRole("textbox", { name: "HEX", exact: true })
  await fillHexColor(hexInput, "#2A6BCD")
  await page.keyboard.press("Escape")
  await expect(colorDialog).toBeHidden()
  await imageDetail.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await expect(imageDetail).toBeHidden()

  await page.getByRole("button", { name: "메모 추가", exact: true }).click()
  const memoTray = page.getByRole("toolbar", { name: "메모 도구", exact: true })
  await expect(memoTray).toBeVisible()
  await memoTray.getByRole("button", { name: "상세", exact: true }).click()
  const memoDetail = page.getByRole("complementary", { name: "메모 상세", exact: true })
  await expect(memoDetail).toBeVisible()
  await memoDetail.getByRole("textbox", { name: "메모", exact: true }).fill("독립 메모 내용")
  await memoDetail.getByRole("button", { name: "상세 닫기", exact: true }).click()
  await expect(memoDetail).toBeHidden()

  const editor = await context.newPage()
  const response = await editor.goto(originalUrl)
  expect(response?.status()).toBe(200)
  const original = await exportPng(editor)
  expect(original.readUInt32BE(16)).toBe(imageSize.width + (exportPadding * 2))
  await editor.close()

  const { filename: archiveName, bytes: archiveBytes } = await saveArchiveZip(page)
  const manifest = await readZipManifest<ArchivedManifest>(archiveBytes)
  expect(manifest.version).toBe(3)
  expect(manifest.placements[0]?.label).toBe("기준")
  expect(manifest.placements[0]?.border).toEqual({ enabled: true, width: 4, color: "#2A6BCD" })
  expect(manifest.memos[0]?.body).toBe("독립 메모 내용")

  const archiveFile = { name: archiveName, mimeType: "application/zip", buffer: archiveBytes }
  await page.getByRole("link", { name: "프로젝트 목록", exact: true }).click()
  const [choosing] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "ZIP 불러오기", exact: true }).click(),
  ])
  await choosing.setFiles(archiveFile)
  const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기" })
  await dialog.getByRole("button", { name: "불러오기", exact: true }).click()
  await expect(page).toHaveURL(/\/projects\/.+/)
  expect(page.url()).not.toBe(originalUrl)
  await page.reload()
  expect(await exportPng(page)).toEqual(original)

  await fitCanvasView(page)
  await paintedFrame(page)
  const photoPoint = await findCanvasColorCenter(page, photoColor, { tolerance: 4 })
  await page.mouse.dblclick(photoPoint.x, photoPoint.y)
  await expect(imageDetail).toBeVisible()
  await expect(imageDetail.getByRole("textbox", { name: "이미지 라벨", exact: true })).toHaveValue("기준")
  await expect(imageDetail.getByRole("spinbutton", { name: "테두리 굵기", exact: true })).toHaveValue("4")
  await expect(imageDetail.getByRole("button", { name: "테두리 색상", exact: true })).toHaveText(/#2A6BCD/i)
  await imageDetail.getByRole("button", { name: "상세 닫기", exact: true }).click()

  const memoPoint = await findCanvasColorCenter(page, memoColor, { tolerance: 4 })
  await page.mouse.click(memoPoint.x, memoPoint.y)
  await expect(memoTray).toBeVisible()
  await memoTray.getByRole("button", { name: "상세", exact: true }).click()
  await expect(memoDetail).toBeVisible()
  await expect(memoDetail.getByRole("textbox", { name: "메모", exact: true })).toHaveValue("독립 메모 내용")
})

test("프로젝트 생성, 편집과 파일 저장 전 과정에서 외부 호스트로 네트워크 요청을 보내지 않는다", async ({ page }) => {
  const recordedUrls: string[] = []
  page.on("request", (request) => {
    const url = request.url()
    if (url.startsWith("http:") || url.startsWith("https:")) {
      recordedUrls.push(url)
    }
  })

  await page.goto("/")
  const allowedOrigin = new URL(page.url()).origin

  await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
  await expect(page).toHaveURL(/\/projects\/.+/)
  await uploadImage(page)
  await expect(page.getByRole("button", { name: "이미지 내보내기", exact: true })).toBeEnabled()
  await exportPng(page)
  await saveArchiveZip(page)

  expect(recordedUrls.length).toBeGreaterThan(0)
  const externalUrls = recordedUrls.filter((url) => new URL(url).origin !== allowedOrigin)
  expect(externalUrls).toEqual([])
})
