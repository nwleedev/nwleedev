import { memoTextRect, type Rect } from "@/entities/project"
import type { ExportRequest, ExportResult, Region } from "@/features/export-image"
import { fitsOutput, maximumExportBytes, overlapsOutput } from "@/shared/export"

const memoFont = "12px Arial, sans-serif"
const memoLineHeight = 14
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

function clipShape(region: Region | undefined, bounds: Rect) {
  if (!region || region.kind === "rectangle") return undefined
  const path = new Path2D()
  if (region.kind === "ellipse") {
    const rx = bounds.width / 2
    const ry = bounds.height / 2
    const cx = bounds.x + rx
    const cy = bounds.y + ry
    path.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    return { path, svg: `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>` }
  }
  const [first, ...rest] = region.points
  if (!first) return undefined
  path.moveTo(first.x, first.y)
  for (const point of rest) path.lineTo(point.x, point.y)
  path.closePath()
  const points = region.points.map(({ x, y }) => `${x},${y}`).join(" ")
  return { path, svg: `<polygon points="${points}"/>` }
}

function memoLines(context: OffscreenCanvasRenderingContext2D, body: string, width: number) {
  const lines: string[] = []
  for (const paragraph of body.split("\n")) {
    let line = ""
    for (const character of paragraph) {
      const next = line + character
      if (line && context.measureText(next).width > width) {
        lines.push(line)
        line = character
      } else line = next
    }
    lines.push(line)
  }
  return lines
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

async function compressImage(bitmap: ImageBitmap, quality: number) {
  const { width, height } = bitmap
  const source = new OffscreenCanvas(width, height)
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
}

export async function render(request: ExportRequest, previewScale = 1): Promise<ExportResult> {
  const { bounds, region, format, quality, images, paper, ink } = request
  if (!fitsOutput({ ...bounds, width: Math.ceil(bounds.width * previewScale), height: Math.ceil(bounds.height * previewScale) })) throw new Error("Export dimensions exceed limits")
  const svg = format === "svg"
  const { width, height } = bounds
  const canvas = svg
    ? new OffscreenCanvas(1, 1)
    : new OffscreenCanvas(Math.ceil(width * previewScale), Math.ceil(height * previewScale))
  const context = canvas.getContext("2d", { colorSpace: "srgb" })
  if (!context) throw new Error("Image export context unavailable")
  context.imageSmoothingQuality = "high"
  context.font = memoFont
  context.textBaseline = "top"
  if (format === "jpg") {
    context.fillStyle = jpegBackground
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.scale(previewScale, previewScale)
  context.translate(-bounds.x, -bounds.y)
  const clip = clipShape(region, bounds)
  if (clip) context.clip(clip.path)
  const markup: string[] = []
  let clippedMemo = false

  for (const { rect, original, quality: imageQuality, crop, memo } of images) {
    if (overlapsOutput(bounds, rect)) {
      if (svg) {
        const data = await dataUrl(original)
        const href = xml(data)
        if (crop) {
          const { x, y, width, height } = crop.source
          const originalRect = { x: 0, y: 0, ...crop.originalSize }
          markup.push(`<svg ${svgRect(rect)} viewBox="${x} ${y} ${width} ${height}" preserveAspectRatio="none" overflow="hidden"><image ${svgRect(originalRect)} href="${href}"/></svg>`)
        } else {
          markup.push(`<image ${svgRect(rect)} preserveAspectRatio="none" href="${href}"/>`)
        }
      } else {
        let bitmap = await createImageBitmap(original)
        try {
          if (format === "jpg" && imageQuality < 1) {
            const compressed = await compressImage(bitmap, imageQuality)
            bitmap.close()
            bitmap = compressed
          }
          if (crop) {
            const { x, y, width, height } = crop.source
            context.drawImage(bitmap, x, y, width, height, rect.x, rect.y, rect.width, rect.height)
          } else {
            context.drawImage(bitmap, rect.x, rect.y, rect.width, rect.height)
          }
        } finally {
          bitmap.close()
        }
      }
    }
    if (!memo || !overlapsOutput(bounds, memo.rect)) continue
    const box = memo.rect
    const textBox = memoTextRect(box)
    const lines = textBox.width > 0 ? memoLines(context, memo.body, textBox.width) : []
    const maxLines = Math.floor(textBox.height / memoLineHeight)
    clippedMemo ||= !!memo.body && (textBox.width === 0 || lines.length > maxLines ||
      lines.some((line) => context.measureText(line).width > textBox.width))
    if (svg) {
      const id = `memo-${markup.length}`
      markup.push(`<clipPath id="${id}"><rect ${svgRect(textBox)}/></clipPath><rect ${svgRect(box)} fill="${xml(paper)}"/>`)
      markup.push(`<g clip-path="url(#${id})" fill="${xml(ink)}" font-family="Arial,sans-serif" font-size="12" dominant-baseline="hanging">`)
      lines.slice(0, maxLines).forEach((line, index) => markup.push(`<text x="${textBox.x}" y="${textBox.y + index * memoLineHeight}" xml:space="preserve">${xml(line)}</text>`))
      markup.push("</g>")
    } else {
      context.save()
      context.fillStyle = paper
      context.fillRect(box.x, box.y, box.width, box.height)
      context.beginPath()
      context.rect(textBox.x, textBox.y, textBox.width, textBox.height)
      context.clip()
      context.fillStyle = ink
      lines.slice(0, maxLines).forEach((line, index) => context.fillText(line, textBox.x, textBox.y + index * memoLineHeight))
      context.restore()
    }
  }
  if (svg) {
    const start = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${bounds.x} ${bounds.y} ${width} ${height}">`
    const mask = clip ? `<defs><clipPath id="selection">${clip.svg}</clipPath></defs><g clip-path="url(#selection)">` : ""
    const blob = new Blob([start, mask, ...markup, clip ? "</g></svg>" : "</svg>"], { type: "image/svg+xml" })
    if (Math.max(width, height) <= previewDimension) return { blob, clippedMemo }
    const scale = previewDimension / Math.max(width, height)
    const preview = await render({ ...request, format: "png" }, scale)
    return { blob, previewBlob: preview.blob, clippedMemo }
  }
  const type = format === "jpg" ? "image/jpeg" : "image/png"
  const blob = await canvas.convertToBlob({ type, quality })
  if (blob.type !== type) throw new Error("Output image format unavailable")
  const longestSide = Math.max(canvas.width, canvas.height)
  if (format === "png" && longestSide > previewDimension && blob.size <= maximumExportBytes) {
    const scale = previewDimension / longestSide
    const preview = new OffscreenCanvas(Math.ceil(width * scale), Math.ceil(height * scale))
    const previewContext = preview.getContext("2d", { colorSpace: "srgb" })
    if (previewContext) {
      previewContext.imageSmoothingQuality = "high"
      previewContext.drawImage(canvas, 0, 0, preview.width, preview.height)
      const previewBlob = await preview.convertToBlob({ type })
      return { blob, previewBlob, clippedMemo }
    }
  }
  return { blob, clippedMemo }
}
