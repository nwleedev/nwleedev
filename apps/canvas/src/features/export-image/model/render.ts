import {
  badgePaddingX,
  borderInsetRect,
  borderOuterBounds,
  borderOutsetRect,
  defaultMemoBackgroundColor,
  truncateBadgeLabel,
  type BorderStyle,
  type Rect,
} from "@/entities/project"
import { deriveSurfaceContrastPalette } from "@/shared/color"
import { fitsOutput, overlapsOutput } from "@/shared/export"

import { layoutMemo } from "./memo-layout"
import {
  defaultBadgePaint,
  type BadgePaint,
  type ExportBadge,
  type ExportGroupFrame,
  type ExportImage,
  type ExportRequest,
  type ExportResult,
  type ExportStandaloneMemo,
} from "./request"
import { clipShape } from "./selection-mask"

const jpegBackground = "#ffffff"
const alphaOffset = 3
const bytesPerPixel = 4
const opaque = 255
const scanRows = 64
const previewDimension = 768
const badgeFontFamily = "system-ui, sans-serif"
const badgeFontSize = 11.5
const badgeFont = `600 ${badgeFontSize}px ${badgeFontFamily}`
const minimumBoldOffset = 0.25
const boldOffsetRatio = 0.025
const codeCornerRadius = 2
const xmlInvalidCharacters = /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu
const xmlAllowedWhitespace = new Set(["\t", "\n", "\r"])
const escapeCharacters = /[&<>"']/gu
const xmlEntities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }

const maximumDecodedBitmaps = 24
const decodedBitmaps = new Map<string, ImageBitmap>()

type SceneItem =
  | { kind: "image"; id: string; zIndex: number; image: ExportImage }
  | { kind: "group"; id: string; zIndex: number; group: ExportGroupFrame; members: readonly ExportImage[] }
  | { kind: "memo"; id: string; zIndex: number; memo: ExportStandaloneMemo }

const sceneKindRank: Record<SceneItem["kind"], number> = {
  group: 0,
  image: 1,
  memo: 2,
}

function compareIds(left: string, right: string) {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

function buildRenderScene(request: ExportRequest): SceneItem[] {
  const groups = request.groups ?? []
  const groupIds = new Set(groups.map(({ id }) => id))
  const membersByGroup = new Map<string, ExportImage[]>()
  const items: SceneItem[] = []

  for (const image of request.images) {
    if (image.groupId !== undefined && groupIds.has(image.groupId)) {
      const list = membersByGroup.get(image.groupId)
      if (list) list.push(image)
      else membersByGroup.set(image.groupId, [image])
      continue
    }
    items.push({ kind: "image", id: image.id, zIndex: image.zIndex ?? 0, image })
  }

  for (const group of groups) {
    const members = [...(membersByGroup.get(group.id) ?? [])].sort((left, right) => {
      const zDifference = (left.zIndex ?? 0) - (right.zIndex ?? 0)
      return zDifference !== 0 ? zDifference : compareIds(left.id, right.id)
    })
    items.push({ kind: "group", id: group.id, zIndex: group.zIndex, group, members })
  }

  for (const memo of request.memos ?? []) {
    items.push({ kind: "memo", id: memo.id, zIndex: memo.zIndex, memo })
  }

  return items.sort((left, right) => {
    const zDifference = left.zIndex - right.zIndex
    if (zDifference !== 0) return zDifference
    const kindDifference = sceneKindRank[left.kind] - sceneKindRank[right.kind]
    if (kindDifference !== 0) return kindDifference
    return compareIds(left.id, right.id)
  })
}

function sanitizeXml(text: string) {
  return text.replace(xmlInvalidCharacters, (character) => {
    const code = character.charCodeAt(0)
    const isValidControl = (code >= 0x7f) && (code <= 0x9f)
    if (isValidControl || xmlAllowedWhitespace.has(character)) return character
    return ""
  })
}

function xml(text: string) {
  return sanitizeXml(text).replace(escapeCharacters, (char) => xmlEntities[char] ?? char)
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

function hasPositiveSize({ width, height }: Rect) {
  return (width > 0) && (height > 0)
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
  if (!hasPositiveSize(layer)) return ""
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

function bitmapCacheKey(image: ExportImage) {
  return `${image.id}:${image.original.size}:${image.original.type}`
}

async function readDecodedBitmap(image: ExportImage) {
  const key = bitmapCacheKey(image)
  const cached = decodedBitmaps.get(key)
  if (cached) {
    const usable = (cached.width > 0) && (cached.height > 0)
    decodedBitmaps.delete(key)
    if (usable) {
      decodedBitmaps.set(key, cached)
      return cached
    }
  }
  const created = await createImageBitmap(image.original)
  const existing = decodedBitmaps.get(key)
  if (existing) {
    const usable = (existing.width > 0) && (existing.height > 0)
    decodedBitmaps.delete(key)
    if (usable) {
      created.close()
      decodedBitmaps.set(key, existing)
      return existing
    }
  }
  decodedBitmaps.set(key, created)
  while (decodedBitmaps.size > maximumDecodedBitmaps) {
    const oldest = decodedBitmaps.keys().next()
    if (oldest.done) break
    const evicted = decodedBitmaps.get(oldest.value)
    decodedBitmaps.delete(oldest.value)
    evicted?.close()
  }
  return created
}

async function drawImage(context: OffscreenCanvasRenderingContext2D, image: ExportImage, format: ExportRequest["format"]) {
  const { rect, quality, crop } = image
  const cached = await readDecodedBitmap(image)
  const needsCompression = (format === "jpg") && (quality < 1)
  let temporary: ImageBitmap | undefined
  try {
    if (needsCompression) {
      temporary = await compressImage(cached, quality)
    }
    const bitmap = temporary ?? cached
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
    temporary?.close()
  }
}

function drawInsideBorder(context: OffscreenCanvasRenderingContext2D, rect: Rect, border: BorderStyle) {
  if (!border.enabled || border.width <= 0) return
  const inset = borderInsetRect(rect, border.width)
  if (!hasPositiveSize(inset.rect)) return
  context.save()
  context.globalAlpha = 1
  if (inset.filled) {
    context.fillStyle = border.color
    context.fillRect(inset.rect.x, inset.rect.y, inset.rect.width, inset.rect.height)
  } else if (inset.strokeWidth > 0) {
    context.strokeStyle = border.color
    context.lineWidth = inset.strokeWidth
    context.strokeRect(inset.rect.x, inset.rect.y, inset.rect.width, inset.rect.height)
  }
  context.restore()
}

function drawOutsideBorder(context: OffscreenCanvasRenderingContext2D, frame: Rect, border: BorderStyle) {
  if (!border.enabled || border.width <= 0) return
  const outset = borderOutsetRect(frame, border.width)
  if (!hasPositiveSize(outset)) return
  context.save()
  context.globalAlpha = 1
  context.strokeStyle = border.color
  context.lineWidth = border.width
  context.strokeRect(outset.x, outset.y, outset.width, outset.height)
  context.restore()
}

function drawBadge(context: OffscreenCanvasRenderingContext2D, badge: ExportBadge, paint: BadgePaint) {
  const { rect, label, kind } = badge
  if (!hasPositiveSize(rect)) return
  const surface = kind === "group" ? paint.groupSurface : paint.surface
  const stroke = kind === "group" ? paint.groupBorder : paint.border
  const textWidth = Math.max(0, rect.width - (badgePaddingX * 2))

  context.save()
  context.globalAlpha = 1
  context.fillStyle = surface
  context.fillRect(rect.x, rect.y, rect.width, rect.height)
  if ((rect.width > 1) && (rect.height > 1)) {
    context.strokeStyle = stroke
    context.lineWidth = 1
    context.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.width - 1, rect.height - 1)
  }
  if (textWidth > 0) {
    context.beginPath()
    context.rect(rect.x + badgePaddingX, rect.y, textWidth, rect.height)
    context.clip()
    context.fillStyle = paint.ink
    context.font = badgeFont
    context.textBaseline = "middle"
    const displayLabel = truncateBadgeLabel(label, textWidth, (text) => context.measureText(text).width)
    context.fillText(displayLabel, rect.x + badgePaddingX, rect.y + (rect.height / 2))
  }
  context.restore()
}

function memoBoldOffset(fontSize: number) {
  return Math.max(minimumBoldOffset, fontSize * boldOffsetRatio)
}

function drawMemo(
  context: OffscreenCanvasRenderingContext2D,
  box: Rect,
  layout: ReturnType<typeof layoutMemo>,
  backgroundColor: string,
) {
  const { textBox, styledLines, fontSize, lineHeight, font } = layout
  const palette = deriveSurfaceContrastPalette(backgroundColor)
  const boldOffset = memoBoldOffset(fontSize)
  context.save()
  context.globalAlpha = 1
  context.fillStyle = backgroundColor
  context.fillRect(box.x, box.y, box.width, box.height)
  context.beginPath()
  context.rect(textBox.x, textBox.y, textBox.width, textBox.height)
  context.clip()
  context.font = font
  context.textBaseline = "top"
  styledLines.forEach((line, index) => {
    const lineY = textBox.y + (index * lineHeight)
    for (const segment of line.segments) {
      const segmentX = textBox.x + segment.x
      if ((segment.kind === "code") && (segment.width > 0)) {
        context.fillStyle = palette.codeSurface
        context.fillRect(segmentX, lineY, segment.width, lineHeight)
      }
      const isMarker = segment.kind === "marker"
      const isBold = (line.kind === "heading") || (segment.kind === "strong")
      context.fillStyle = isMarker ? palette.syntaxMarker : palette.foreground
      if (isBold) {
        context.fillText(segment.text, segmentX - boldOffset, lineY)
        context.fillText(segment.text, segmentX, lineY)
        context.fillText(segment.text, segmentX + boldOffset, lineY)
      } else {
        context.fillText(segment.text, segmentX, lineY)
      }
    }
  })
  context.restore()
}

type RenderPipeline = {
  bounds: Rect
  clip: Path2D | undefined
  context: OffscreenCanvasRenderingContext2D
  format: ExportRequest["format"]
  svg: boolean
  badgePaint: BadgePaint
  memoTypography: ExportRequest["memoTypography"]
  markup: string[]
  markRootClip: () => void
}

async function renderInsideBorder(pipeline: RenderPipeline, rect: Rect, border: BorderStyle | undefined) {
  if (!border || !border.enabled || border.width <= 0) return
  if (!overlapsOutput(pipeline.bounds, rect)) return
  const inset = borderInsetRect(rect, border.width)
  if (!hasPositiveSize(inset.rect)) return

  if (!pipeline.svg) {
    drawInsideBorder(pipeline.context, rect, border)
    return
  }
  if (pipeline.clip) {
    const layer = await rasterLayer(rect, pipeline.bounds, pipeline.clip, (target) => drawInsideBorder(target, rect, border))
    if (layer) pipeline.markup.push(layer)
    return
  }
  if (extendsOutside(rect, pipeline.bounds)) pipeline.markRootClip()
  if (inset.filled) {
    pipeline.markup.push(`<rect ${svgRect(inset.rect)} fill="${xml(border.color)}"/>`)
    return
  }
  if (inset.strokeWidth > 0) {
    pipeline.markup.push(
      `<rect ${svgRect(inset.rect)} fill="none" stroke="${xml(border.color)}" stroke-width="${inset.strokeWidth}"/>`,
    )
  }
}

async function renderOutsideBorder(pipeline: RenderPipeline, frame: Rect, border: BorderStyle) {
  if (!border.enabled || border.width <= 0) return
  const outer = borderOuterBounds(frame, border.width)
  if (!overlapsOutput(pipeline.bounds, outer)) return
  const outset = borderOutsetRect(frame, border.width)
  if (!hasPositiveSize(outset)) return

  if (!pipeline.svg) {
    drawOutsideBorder(pipeline.context, frame, border)
    return
  }
  if (pipeline.clip) {
    const layer = await rasterLayer(outer, pipeline.bounds, pipeline.clip, (target) => drawOutsideBorder(target, frame, border))
    if (layer) pipeline.markup.push(layer)
    return
  }
  if (extendsOutside(outer, pipeline.bounds)) pipeline.markRootClip()
  pipeline.markup.push(
    `<rect ${svgRect(outset)} fill="none" stroke="${xml(border.color)}" stroke-width="${border.width}"/>`,
  )
}

async function renderBadge(pipeline: RenderPipeline, badge: ExportBadge | undefined) {
  if (!badge || !hasPositiveSize(badge.rect)) return
  if (!overlapsOutput(pipeline.bounds, badge.rect)) return

  if (!pipeline.svg) {
    drawBadge(pipeline.context, badge, pipeline.badgePaint)
    return
  }
  if (pipeline.clip) {
    const layer = await rasterLayer(badge.rect, pipeline.bounds, pipeline.clip, (target) => drawBadge(target, badge, pipeline.badgePaint))
    if (layer) pipeline.markup.push(layer)
    return
  }
  if (extendsOutside(badge.rect, pipeline.bounds)) pipeline.markRootClip()
  const { rect, label, kind } = badge
  const surface = kind === "group" ? pipeline.badgePaint.groupSurface : pipeline.badgePaint.surface
  const stroke = kind === "group" ? pipeline.badgePaint.groupBorder : pipeline.badgePaint.border
  const textWidth = Math.max(0, rect.width - (badgePaddingX * 2))

  pipeline.markup.push(`<rect ${svgRect(rect)} fill="${xml(surface)}"/>`)
  if ((rect.width > 1) && (rect.height > 1)) {
    const strokeRect = { x: rect.x + 0.5, y: rect.y + 0.5, width: rect.width - 1, height: rect.height - 1 }
    pipeline.markup.push(`<rect ${svgRect(strokeRect)} fill="none" stroke="${xml(stroke)}" stroke-width="1"/>`)
  }
  if (textWidth > 0) {
    const clipId = `badge-${pipeline.markup.length}`
    const textRect = { x: rect.x + badgePaddingX, y: rect.y, width: textWidth, height: rect.height }
    const textY = rect.y + (rect.height / 2)
    pipeline.context.font = badgeFont
    const displayLabel = truncateBadgeLabel(label, textWidth, (text) => pipeline.context.measureText(text).width)
    pipeline.markup.push(`<clipPath id="${clipId}"><rect ${svgRect(textRect)}/></clipPath>`)
    pipeline.markup.push(
      `<text x="${textRect.x}" y="${textY}" clip-path="url(#${clipId})" fill="${xml(pipeline.badgePaint.ink)}" font-family="${xml(badgeFontFamily)}" font-size="${badgeFontSize}" font-weight="600" dominant-baseline="central" xml:space="preserve">${xml(displayLabel)}</text>`,
    )
  }
}

async function renderImageItem(pipeline: RenderPipeline, image: ExportImage) {
  const { rect, original, crop } = image
  if (hasPositiveSize(rect) && overlapsOutput(pipeline.bounds, rect)) {
    if (pipeline.svg) {
      const rasterize = Boolean(crop || pipeline.clip) || extendsOutside(rect, pipeline.bounds)
      const layer = rasterize
        ? await rasterLayer(rect, pipeline.bounds, pipeline.clip, (target) => drawImage(target, image, pipeline.format))
        : await svgImage(rect, original, image.opacity ?? 1)
      if (layer) pipeline.markup.push(layer)
    } else {
      await drawImage(pipeline.context, image, pipeline.format)
    }
    await renderInsideBorder(pipeline, rect, image.border)
  }
  await renderBadge(pipeline, image.badge)
}

async function renderMemoItem(pipeline: RenderPipeline, memo: ExportStandaloneMemo) {
  const box = memo.rect
  if (!hasPositiveSize(box) || !overlapsOutput(pipeline.bounds, box)) return
  const layout = layoutMemo(pipeline.context, memo, pipeline.format, pipeline.memoTypography)
  const backgroundColor = memo.backgroundColor ?? defaultMemoBackgroundColor
  const palette = deriveSurfaceContrastPalette(backgroundColor)
  const { textBox, styledLines, fontFamily, fontSize, lineHeight } = layout

  if (!pipeline.svg) {
    drawMemo(pipeline.context, box, layout, backgroundColor)
    return
  }
  if (pipeline.clip || extendsOutside(box, pipeline.bounds)) {
    const layer = await rasterLayer(box, pipeline.bounds, pipeline.clip, (target) => drawMemo(target, box, layout, backgroundColor))
    if (layer) pipeline.markup.push(layer)
    return
  }
  pipeline.markup.push(`<rect ${svgRect(box)} fill="${xml(backgroundColor)}"/>`)
  if (!hasPositiveSize(textBox)) return
  const id = `memo-${pipeline.markup.length}`
  const boldOffset = memoBoldOffset(fontSize)
  const strokeWidth = boldOffset * 2
  pipeline.markup.push(`<clipPath id="${id}"><rect ${svgRect(textBox)}/></clipPath>`)
  pipeline.markup.push(`<g clip-path="url(#${id})" fill="${xml(palette.foreground)}" font-family="${xml(fontFamily)}" font-size="${fontSize}" font-weight="400" dominant-baseline="hanging">`)
  styledLines.forEach((line, index) => {
    const lineY = textBox.y + (index * lineHeight)
    for (const segment of line.segments) {
      const segmentX = textBox.x + segment.x
      if ((segment.kind === "code") && (segment.width > 0)) {
        const codeRect = { x: segmentX, y: lineY, width: segment.width, height: lineHeight }
        pipeline.markup.push(`<rect ${svgRect(codeRect)} rx="${codeCornerRadius}" fill="${xml(palette.codeSurface)}"/>`)
      }
      const isMarker = segment.kind === "marker"
      const isBold = (line.kind === "heading") || (segment.kind === "strong")
      const textColor = isMarker ? palette.syntaxMarker : palette.foreground
      const fillAttr = isMarker ? ` fill="${xml(palette.syntaxMarker)}"` : ""
      const emphasisAttr = isBold
        ? ` stroke="${xml(textColor)}" stroke-width="${strokeWidth}" paint-order="stroke"`
        : ""
      pipeline.markup.push(
        `<text x="${segmentX}" y="${lineY}"${fillAttr}${emphasisAttr} xml:space="preserve">${xml(segment.text)}</text>`,
      )
    }
  })
  pipeline.markup.push("</g>")
}

export async function render(request: ExportRequest, previewScale = 1): Promise<ExportResult> {
  if (request.previewOnly) {
    const { width, height } = request.bounds
    const scale = Math.min(1, previewDimension / Math.max(width, height))
    const format = request.format === "svg" ? "png" : request.format
    return render({ ...request, format, previewOnly: false }, scale)
  }
  const { bounds, region, format, quality } = request
  const outputBounds = {
    ...bounds,
    width: Math.ceil(bounds.width * previewScale),
    height: Math.ceil(bounds.height * previewScale),
  }
  if (!fitsOutput(outputBounds)) throw new Error("Export dimensions exceed limits")
  const svg = format === "svg"
  const { width, height } = bounds
  const canvas = svg
    ? new OffscreenCanvas(1, 1)
    : new OffscreenCanvas(outputBounds.width, outputBounds.height)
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
    let needsRootClip = false
    const pipeline: RenderPipeline = {
      bounds,
      clip,
      context,
      format,
      svg,
      badgePaint: request.badgePaint ?? defaultBadgePaint,
      memoTypography: request.memoTypography,
      markup,
      markRootClip: () => {
        needsRootClip = true
      },
    }

    for (const item of buildRenderScene(request)) {
      if (item.kind === "image") {
        await renderImageItem(pipeline, item.image)
        continue
      }
      if (item.kind === "group") {
        await renderOutsideBorder(pipeline, item.group.bounds, item.group.border)
        for (const member of item.members) {
          await renderImageItem(pipeline, member)
        }
        await renderBadge(pipeline, item.group.badge)
        continue
      }
      await renderMemoItem(pipeline, item.memo)
    }

    if (svg) {
      const start = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${bounds.x} ${bounds.y} ${width} ${height}">`
      const body = needsRootClip
        ? [`<clipPath id="export-bounds"><rect ${svgRect(bounds)}/></clipPath><g clip-path="url(#export-bounds)">`, ...markup, "</g>"]
        : markup
      const blob = new Blob([start, ...body, "</svg>"], { type: "image/svg+xml" })
      return { blob, clippedMemo: false }
    }
    const type = format === "jpg" ? "image/jpeg" : "image/png"
    const blob = format === "jpg" ? await canvas.convertToBlob({ type, quality }) : await canvas.convertToBlob({ type })
    if (blob.type !== type) throw new Error("Output image format unavailable")
    return { blob, clippedMemo: false }
  } finally {
    canvas.width = 0
  }
}
