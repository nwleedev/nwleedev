import type { Page } from "@playwright/test"

export type RgbColor = readonly [number, number, number]

export type ImageFixtureSpec = {
  name: string
  color: RgbColor
  width?: number
  height?: number
}

const defaultImageSize = { width: 120, height: 80 } as const

export async function createSolidPngBase64(
  page: Page,
  size: { width: number; height: number },
  color: RgbColor,
): Promise<string> {
  return page.evaluate(({ width, height, rgb }) => {
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas 2D context is unavailable")
    context.fillStyle = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
    context.fillRect(0, 0, width, height)
    const dataUrl = canvas.toDataURL("image/png")
    const commaIndex = dataUrl.indexOf(",")
    if (commaIndex < 0) throw new Error("PNG data URL payload is unavailable")
    return dataUrl.slice(commaIndex + 1)
  }, { width: size.width, height: size.height, rgb: color })
}

export async function createSolidPngBuffer(
  page: Page,
  size: { width: number; height: number },
  color: RgbColor,
): Promise<Buffer> {
  const base64 = await createSolidPngBase64(page, size, color)
  return Buffer.from(base64, "base64")
}

export async function uploadImagesViaChooser(
  page: Page,
  files: readonly ImageFixtureSpec[],
  options?: { touch?: boolean; defaultSize?: { width: number; height: number } },
): Promise<void> {
  const fallbackSize = options?.defaultSize ?? defaultImageSize
  const payloads: Array<{ name: string; mimeType: string; buffer: Buffer }> = []

  for (const spec of files) {
    const width = spec.width ?? fallbackSize.width
    const height = spec.height ?? fallbackSize.height
    const buffer = await createSolidPngBuffer(page, { width, height }, spec.color)
    payloads.push({ name: spec.name, mimeType: "image/png", buffer })
  }

  const addButton = page.getByRole("button", { name: "이미지 추가", exact: true })
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    options?.touch ? addButton.tap() : addButton.click(),
  ])
  await chooser.setFiles(payloads)
}
