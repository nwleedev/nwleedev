import { readFile } from "node:fs/promises"
import type { Download, Page } from "@playwright/test"
import { BlobReader, TextWriter, ZipReader } from "@zip.js/zip.js"

const zipSignature = [0x50, 0x4b, 0x03, 0x04] as const
const pngSignature = [0x89, 0x50, 0x4e, 0x47] as const

function matchesSignature(bytes: Buffer, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false
  for (let index = 0; index < signature.length; index++) {
    if (bytes[index] !== signature[index]) return false
  }
  return true
}

export async function readDownloadBytes(download: Download): Promise<Buffer> {
  let filePath: string | null = null
  try {
    filePath = await download.path()
  } catch {
    filePath = null
  }
  if (filePath) {
    return readFile(filePath)
  }

  const stream = await download.createReadStream()
  if (!stream) throw new Error("Download stream is unavailable")
  const chunks: Buffer[] = []
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

export function isZipHeader(bytes: Buffer): boolean {
  return matchesSignature(bytes, zipSignature)
}

export function isPngHeader(bytes: Buffer): boolean {
  return matchesSignature(bytes, pngSignature)
}

export async function readZipManifest<T>(bytes: Buffer): Promise<T> {
  const archive = new ZipReader(new BlobReader(new Blob([new Uint8Array(bytes)])))
  try {
    const entries = await archive.getEntries()
    const manifestEntry = entries.find((entry) => entry.filename === "manifest.json")
    if (!manifestEntry || manifestEntry.directory) {
      throw new Error("manifest.json is unavailable in ZIP archive")
    }
    const content = await manifestEntry.getData(new TextWriter())
    return JSON.parse(content) as T
  } finally {
    await archive.close()
  }
}

export async function saveArchiveZip(
  page: Page,
  options?: { compact?: boolean },
): Promise<{ filename: string; bytes: Buffer }> {
  const compact = options?.compact ?? false
  if (compact) {
    const fileMenu = page.getByRole("button", { name: "파일 메뉴", exact: true })
    await fileMenu.tap()
  }

  const saveControl = page.getByRole(compact ? "menuitem" : "button", {
    name: "편집용 ZIP 저장",
    exact: true,
  })
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    compact ? saveControl.tap() : saveControl.click(),
  ])

  const filename = download.suggestedFilename()
  if (!filename.endsWith(".nwlee.zip")) {
    throw new Error(`Expected .nwlee.zip filename, got ${filename}`)
  }

  const bytes = await readDownloadBytes(download)
  if (!isZipHeader(bytes)) {
    throw new Error(`Downloaded archive ${filename} does not start with a ZIP header`)
  }

  return { filename, bytes }
}
