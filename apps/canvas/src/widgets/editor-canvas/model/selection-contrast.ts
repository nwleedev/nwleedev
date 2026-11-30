import type { Rect } from "@/entities/project"
import { contrastRatio, hexChannels, relativeLuminance } from "@/shared/color"

const samples = 8
const contrastThreshold = 3
const darkLine = "#211D20"
const lightLine = "#FFFFFF"

export function sampleSelectionImage(image: HTMLImageElement, crop?: Rect) {
  const tile = document.createElement("canvas")
  tile.width = samples
  tile.height = samples
  const context = tile.getContext("2d", { willReadFrequently: true })
  if (!context) return
  try {
    if (crop) context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, samples, samples)
    else context.drawImage(image, 0, 0, samples, samples)
    return context.getImageData(0, 0, samples, samples).data
  } catch {
    return undefined
  }
}

export function selectionContrast(pixels: Uint8ClampedArray, frame: Rect, outline: Rect,
  colors: { accent: string; background: string }, opacity: number) {
  const accent = hexChannels(colors.accent)
  const background = hexChannels(colors.background)
  if (!accent || !background) return []
  const accentLight = relativeLuminance(...accent)
  const right = frame.x + frame.width
  const bottom = frame.y + frame.height
  const sides = [
    { edge: "top", visible: frame.y === outline.y, horizontal: true, at: frame.y, row: 0, column: 0 },
    { edge: "bottom", visible: bottom === outline.y + outline.height, horizontal: true, at: bottom, row: samples - 1, column: 0 },
    { edge: "left", visible: frame.x === outline.x, horizontal: false, at: frame.x, row: 0, column: 0 },
    { edge: "right", visible: right === outline.x + outline.width, horizontal: false, at: right, row: 0, column: samples - 1 },
  ]
  const segments: { id: string; points: number[]; color: string }[] = []
  for (const side of sides) {
    if (!side.visible) continue
    for (let sample = 0; sample < samples; sample += 1) {
      const row = side.horizontal ? side.row : sample
      const column = side.horizontal ? sample : side.column
      const index = (row * samples + column) * 4
      const alpha = (pixels[index + 3] / 255) * opacity
      if (alpha === 0) continue
      const light = relativeLuminance(
        pixels[index] * alpha + background[0] * (1 - alpha),
        pixels[index + 1] * alpha + background[1] * (1 - alpha),
        pixels[index + 2] * alpha + background[2] * (1 - alpha),
      )
      if (contrastRatio(light, accentLight) >= contrastThreshold) continue
      const color = contrastRatio(light, 0) > contrastRatio(light, 1) ? darkLine : lightLine
      const origin = side.horizontal ? frame.x : frame.y
      const step = (side.horizontal ? frame.width : frame.height) / samples
      const start = origin + sample * step
      const end = start + step
      const points = side.horizontal ? [start, side.at, end, side.at] : [side.at, start, side.at, end]
      segments.push({ id: `${side.edge}:${sample}`, points, color })
    }
  }
  return segments
}
