import { readFile, rm } from "node:fs/promises"
import { expect, test as base, webkit, type Page } from "@playwright/test"

const test = base.extend({
  context: async ({ browserName, context, baseURL }, use, testInfo) => {
    if (browserName !== "webkit") {
      await use(context)
      return
    }

    // WebKit의 임시 세션은 IndexedDB에 이미지 Blob을 저장하지 못한다.
    const profile = testInfo.outputPath("webkit-profile")
    const persistent = await webkit.launchPersistentContext(profile, { baseURL, acceptDownloads: true })
    try {
      await use(persistent)
    } finally {
      await persistent.close()
      await rm(profile, { recursive: true, force: true })
    }
  },
})

const imageSize = { width: 120, height: 72 }
const exportPadding = 32

async function uploadImage(page: Page) {
  const image = await page.evaluate(({ width, height }) => {
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const drawing = canvas.getContext("2d")
    if (!drawing) throw new Error("Canvas 2D context is unavailable")
    drawing.fillStyle = "#c34057"
    drawing.fillRect(0, 0, width, height)
    return canvas.toDataURL("image/png").split(",")[1]
  }, imageSize)

  const choosing = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "이미지 추가", exact: true }).click()
  await (await choosing).setFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from(image, "base64") })
}

async function exportPng(page: Page) {
  await page.getByRole("button", { name: "이미지 내보내기", exact: true }).click()
  const save = page.getByRole("button", { name: "이미지 저장", exact: true })
  const started = page.waitForEvent("download")
  await save.click()
  const download = await started
  expect(download.suggestedFilename()).toMatch(/\.png$/)
  return readFile(await download.path())
}

test("편집 주소를 다시 열 수 있고 ZIP에서 복원한 프로젝트의 PNG가 일치한다", async ({ page, context }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "새 프로젝트", exact: true }).click()
  await expect(page).toHaveURL(/\/projects\/.+/)
  const originalUrl = page.url()
  await uploadImage(page)
  await expect(page.getByRole("button", { name: "이미지 내보내기", exact: true })).toBeEnabled()

  const editor = await context.newPage()
  const response = await editor.goto(originalUrl)
  expect(response?.status()).toBe(200)
  const original = await exportPng(editor)
  expect(original.readUInt32BE(16)).toBe(imageSize.width + exportPadding * 2)
  await editor.close()

  const started = page.waitForEvent("download")
  await page.getByRole("button", { name: "편집용 ZIP 저장", exact: true }).click()
  const archive = await started
  const archiveFile = { name: archive.suggestedFilename(), mimeType: "application/zip", buffer: await readFile(await archive.path()) }
  await page.getByRole("link", { name: "프로젝트 목록", exact: true }).click()
  const choosing = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).click()
  await (await choosing).setFiles(archiveFile)
  const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기" })
  await dialog.getByRole("button", { name: "불러오기", exact: true }).click()
  await expect(page).toHaveURL(/\/projects\/.+/)
  expect(page.url()).not.toBe(originalUrl)
  await page.reload()
  expect(await exportPng(page)).toEqual(original)
})
