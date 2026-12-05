import { defaultMemoBackgroundColor, memoInk, type Rect } from "@/entities/project"
import type { ExportImage, ExportRequest, ExportResult } from "./request"
import { fitsOutput, overlapsOutput } from "@/shared/export"

import { layoutMemo } from "./memo-layout"
import { clipShape } from "./selection-mask"
const jpegBackground = "#ffffff"
const alphaOffset = 3
const bytesPerPixel = 4
const opaque = 255
const scanRows = 64
const previewDimension = 768
const escapeCharacters = /[&<>"']/gu
const xmlEntities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }

function xml(text: string) {
  return text.replace(escapeCharacters, (char) => xmlEntities[char] ?? char)
}

function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") resolve(reader.result)
      else reject(new Error("Image data unavailable"))
    }, { once: true })
    reader.addEventListener("error", () => reject(reader.error), { once: true })
    reader.readAsDataURL(blob)
  })
}

function svgRect({ x, y, width, height }: Rect) {
  return `x="${x}" y="${y}" width="${width}" height="${height}"`
}

async function svgImage(rect: Rect, original: Blob, opacity = 1) {
  const href = xml(await dataUrl(original))
  return `<image ${svgRect(rect)} opacity="${opacity}" preserveAspectRatio="none" href="${href}"/>`
}

function outputContext(canvas: OffscreenCanvas) {
  const context = canvas.getContext("2d", { colorSpace: "srgb" })
  if (!context) throw new Error("Image export context unavailable")
  context.imageSmoothingQuality = "high"
  context.textBaseline = "top"
  return context
}

function extendsOutside(rect: Rect, bounds: Rect) {
  const horizontal = (rect.x < bounds.x) || (rect.x + rect.width > bounds.x + bounds.width)
  const vertical = (rect.y < bounds.y) || (rect.y + rect.height > bounds.y + bounds.height)
  return horizontal || vertical
}

async function rasterLayer(
  rect: Rect,
  bounds: Rect,
  clip: Path2D | undefined,
  draw: (context: OffscreenCanvasRenderingContext2D) => void | Promise<void>,
) {
  const x = rect.x - bounds.x
  const y = rect.y - bounds.y
  const left = Math.max(0, Math.floor(x))
  const top = Math.max(0, Math.floor(y))
  const right = Math.min(Math.ceil(bounds.width), Math.ceil(x + rect.width))
  const bottom = Math.min(Math.ceil(bounds.height), Math.ceil(y + rect.height))
  const layer = { x: bounds.x + left, y: bounds.y + top, width: right - left, height: bottom - top }
  const canvas = new OffscreenCanvas(layer.width, layer.height)
  let png: Blob
  try {
    const context = outputContext(canvas)
    context.translate(-layer.x, -layer.y)
    if (clip) context.clip(clip)
    await draw(context)
    png = await canvas.convertToBlob({ type: "image/png" })
  } finally {
    canvas.width = 0
  }
  return svgImage(layer, png)
}

async function compressImage(bitmap: ImageBitmap, quality: number) {
  const { width, height } = bitmap
  const source = new OffscreenCanvas(width, height)
  try {
    const context = source.getContext("2d", { willReadFrequently: true })
    if (!context) throw new Error("Image quality context unavailable")
    context.drawImage(bitmap, 0, 0)
    let alpha: Uint8Array | undefined

    for (let y = 0; y < height; y += scanRows) {
      const pixels = context.getImageData(0, y, width, Math.min(scanRows, height - y))
      const start = y * width
      let changed = false
      for (let i = alphaOffset; i < pixels.data.length; i += bytesPerPixel) {
        const value = pixels.data[i]
        if (value === opaque) continue
        alpha ??= new Uint8Array(width * height).fill(opaque)
        alpha[start + Math.floor(i / bytesPerPixel)] = value
        pixels.data[i] = opaque
        changed = true
      }
      if (changed) context.putImageData(pixels, 0, y)
    }

    const encoded = await source.convertToBlob({ type: "image/jpeg", quality })
    const compressed = await createImageBitmap(encoded)
    if (!alpha) return compressed
    try {
      context.drawImage(compressed, 0, 0)
      for (let y = 0; y < height; y += scanRows) {
        const pixels = context.getImageData(0, y, width, Math.min(scanRows, height - y))
        const start = y * width
        for (let i = alphaOffset; i < pixels.data.length; i += bytesPerPixel) {
          pixels.data[i] = alpha[start + Math.floor(i / bytesPerPixel)]
        }
        context.putImageData(pixels, 0, y)
      }
      return await createImageBitmap(source)
    } finally {
      compressed.close()
    }
  } finally {
    source.width = 0
  }
}

async function drawImage(context: OffscreenCanvasRenderingContext2D, image: ExportImage, format: ExportRequest["format"]) {
  const { rect, original, quality, crop } = image
  let bitmap = await createImageBitmap(original)
  try {
    if (format === "jpg" && quality < 1) {
      const compressed = await compressImage(bitmap, quality)
      bitmap.close()
      bitmap = compressed
    }
    context.save()
    context.globalAlpha *= image.opacity ?? 1
    try {
      if (crop) {
        context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, rect.x, rect.y, rect.width, rect.height)
      } else {
        context.drawImage(bitmap, rect.x, rect.y, rect.width, rect.height)
      }
    } finally {
      context.restore()
    }
  } finally {
    bitmap.close()
  }
}

function drawMemo(
  context: OffscreenCanvasRenderingContext2D,
  box: Rect,
  layout: ReturnType<typeof layoutMemo>,
  { backgroundColor, ink }: { backgroundColor: string; ink: string },
) {
  const { textBox, lines, lineHeight, font } = layout
  context.save()
  context.fillStyle = backgroundColor
  context.fillRect(box.x, box.y, box.width, box.height)
  context.beginPath()
  context.rect(textBox.x, textBox.y, textBox.width, textBox.height)
  context.clip()
  context.fillStyle = ink
  context.font = font
  lines.forEach((line, index) => context.fillText(line, textBox.x, textBox.y + index * lineHeight))
  context.restore()
}

export async function render(request: ExportRequest, previewScale = 1): Promise<ExportResult> {
  if (request.previewOnly) {
    const { width, height } = request.bounds
    const scale = Math.min(1, previewDimension / Math.max(width, height))
    const format = request.format === "svg" ? "png" : request.format
    return render({ ...request, format, previewOnly: false }, scale)
  }
  const { bounds, region, format, quality, images, ink } = request
  if (!fitsOutput({ ...bounds, width: Math.ceil(bounds.width * previewScale), height: Math.ceil(bounds.height * previewScale) })) throw new Error("Export dimensions exceed limits")
  const svg = format === "svg"
  const { width, height } = bounds
  const canvas = svg
    ? new OffscreenCanvas(1, 1)
    : new OffscreenCanvas(Math.ceil(width * previewScale), Math.ceil(height * previewScale))
  try {
    const context = outputContext(canvas)
    if (format === "jpg") {
      context.fillStyle = jpegBackground
      context.fillRect(0, 0, canvas.width, canvas.height)
    }
    context.scale(previewScale, previewScale)
    context.translate(-bounds.x, -bounds.y)
    const clip = clipShape(region, bounds)
    if (clip) context.clip(clip)
    const markup: string[] = []
    let clippedMemo = false

    for (const image of images) {
      const { rect, original, crop, memo } = image
      if (overlapsOutput(bounds, rect)) {
        if (svg) {
          const rasterize = Boolean(crop || clip) || extendsOutside(rect, bounds)
          const layer = rasterize
            ? await rasterLayer(rect, bounds, clip, (target) => drawImage(target, image, format))
            : await svgImage(rect, original, image.opacity ?? 1)
          markup.push(layer)
        } else {
          await drawImage(context, image, format)
        }
      }
      if (!memo || !overlapsOutput(bounds, memo.rect)) continue
      const box = memo.rect
      const layout = layoutMemo(context, memo, format, request.memoTypography)
      const backgroundColor = memo.backgroundColor ?? defaultMemoBackgroundColor
      const textInk = memoInk(backgroundColor, ink)
      const { textBox, lines, clipped, fontFamily, fontSize, lineHeight } = layout
      clippedMemo ||= clipped
      if (svg) {
        if (clip || extendsOutside(box, bounds)) {
          markup.push(await rasterLayer(box, bounds, clip, (target) => drawMemo(target, box, layout, { backgroundColor, ink: textInk })))
          continue
        }
        const id = `memo-${markup.length}`
        markup.push(`<clipPath id="${id}"><rect ${svgRect(textBox)}/></clipPath><rect ${svgRect(box)} fill="${xml(backgroundColor)}"/>`)
        markup.push(`<g clip-path="url(#${id})" fill="${xml(textInk)}" font-family="${xml(fontFamily)}" font-size="${fontSize}" dominant-baseline="hanging">`)
        lines.forEach((line, index) => markup.push(`<text x="${textBox.x}" y="${textBox.y + index * lineHeight}" xml:space="preserve">${xml(line)}</text>`))
        markup.push("</g>")
      } else {
        drawMemo(context, box, layout, { backgroundColor, ink: textInk })
      }
    }
    if (svg) {
      const start = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${bounds.x} ${bounds.y} ${width} ${height}">`
      const blob = new Blob([start, ...markup, "</svg>"], { type: "image/svg+xml" })
      return { blob, clippedMemo }
    }
    const type = format === "jpg" ? "image/jpeg" : "image/png"
    const blob = format === "jpg" ? await canvas.convertToBlob({ type, quality }) : await canvas.convertToBlob({ type })
    if (blob.type !== type) throw new Error("Output image format unavailable")
    return { blob, clippedMemo }
  } finally {
    canvas.width = 0
  }
}
