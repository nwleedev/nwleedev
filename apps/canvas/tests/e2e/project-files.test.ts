import { readFile, rm } from "node:fs/promises"
import { BlobReader, TextWriter, ZipReader } from "@zip.js/zip.js"
import { expect, test as base, webkit, type Page } from "@playwright/test"

const test = base.extend({
  context: async ({ browserName, context, baseURL }, use, testInfo) => {
    if (browserName !== "webkit") {
      await use(context)
      return
    }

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
const photoColor = [195, 64, 87] as const
const memoColor = [255, 255, 255] as const

type ArchivedManifest = {
  version: number
  placements: { label?: string; border?: { enabled: boolean; width: number; color: string } }[]
  memos: { body: string }[]
}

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
  const panel = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
  const save = panel.getByRole("button", { name: "이미지 저장", exact: true })
  const started = page.waitForEvent("download")
  await save.click()
  const download = await started
  expect(download.suggestedFilename()).toMatch(/\.png$/)
  const bytes = await readFile(await download.path())
  await panel.getByRole("button", { name: "이미지 내보내기 닫기", exact: true }).click()
  await expect(panel).toBeHidden()
  return bytes
}

async function readArchiveManifest(bytes: Buffer): Promise<ArchivedManifest> {
  const archive = new ZipReader(new BlobReader(new Blob([new Uint8Array(bytes)])))
  try {
    const entries = await archive.getEntries()
    const manifestEntry = entries.find((entry) => entry.filename === "manifest.json")
    expect(manifestEntry && !manifestEntry.directory).toBe(true)
    if (!manifestEntry || manifestEntry.directory) throw new Error("manifest.json is unavailable")
    return JSON.parse(await manifestEntry.getData(new TextWriter())) as ArchivedManifest
  } finally {
    await archive.close()
  }
}

async function findCanvasColorCenter(page: Page, target: readonly [number, number, number]) {
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve())
    })
  }))
  const canvas = page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas").first()
  await expect(canvas).toBeVisible()
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  if (!box) throw new Error("Canvas bounds are unavailable")
  const handle = await page.waitForFunction((rgb) => {
    const node = document.querySelector<HTMLCanvasElement>('[role="region"][aria-label="캔버스"] canvas')
    if (!node || !node.width || !node.height) return false
    const context = node.getContext("2d")
    if (!context) return false
    const { width, height } = node
    const { data } = context.getImageData(0, 0, width, height)
    let left = width
    let right = -1
    let top = height
    let bottom = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4
        if (Math.abs(data[index] - rgb[0]) > 4 ||
          Math.abs(data[index + 1] - rgb[1]) > 4 ||
          Math.abs(data[index + 2] - rgb[2]) > 4 ||
          data[index + 3] < 250) continue
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    if (right < left || bottom < top) return false
    return { x: ((left + right) / 2) / width, y: ((top + bottom) / 2) / height }
  }, target)
  const ratio = await handle.jsonValue() as { x: number; y: number }
  return { x: box.x + ratio.x * box.width, y: box.y + ratio.y * box.height }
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
  await hexInput.fill("#2A6BCD")
  await hexInput.press("Enter")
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
  expect(original.readUInt32BE(16)).toBe(imageSize.width + exportPadding * 2)
  await editor.close()

  const started = page.waitForEvent("download")
  await page.getByRole("button", { name: "편집용 ZIP 저장", exact: true }).click()
  const archive = await started
  const archiveBytes = await readFile(await archive.path())
  const manifest = await readArchiveManifest(archiveBytes)
  expect(manifest.version).toBe(3)
  expect(manifest.placements[0]?.label).toBe("기준")
  expect(manifest.placements[0]?.border).toEqual({ enabled: true, width: 4, color: "#2A6BCD" })
  expect(manifest.memos[0]?.body).toBe("독립 메모 내용")

  const archiveFile = { name: archive.suggestedFilename(), mimeType: "application/zip", buffer: archiveBytes }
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

  await page.getByRole("button", { name: "전체 보기", exact: true }).click()
  const photoPoint = await findCanvasColorCenter(page, photoColor)
  await page.mouse.dblclick(photoPoint.x, photoPoint.y)
  await expect(imageDetail).toBeVisible()
  await expect(imageDetail.getByRole("textbox", { name: "이미지 라벨", exact: true })).toHaveValue("기준")
  await expect(imageDetail.getByRole("spinbutton", { name: "테두리 굵기", exact: true })).toHaveValue("4")
  await expect(imageDetail.getByRole("button", { name: "테두리 색상", exact: true })).toHaveText(/#2A6BCD/i)
  await imageDetail.getByRole("button", { name: "상세 닫기", exact: true }).click()

  const memoPoint = await findCanvasColorCenter(page, memoColor)
  await page.mouse.click(memoPoint.x, memoPoint.y)
  await expect(memoTray).toBeVisible()
  await memoTray.getByRole("button", { name: "상세", exact: true }).click()
  await expect(memoDetail).toBeVisible()
  await expect(memoDetail.getByRole("textbox", { name: "메모", exact: true })).toHaveValue("독립 메모 내용")
})
