import type { Rect } from "@/entities/project"

const samples = 8
const contrastThreshold = 3
const darkLine = "#211D20"
const lightLine = "#FFFFFF"

function luminance(red: number, green: number, blue: number) {
  function linear(channel: number) {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

function contrast(first: number, second: number) {
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

function channels(color: string) {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/iu.exec(color)
  if (match) return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)] as const
}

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
  const accent = channels(colors.accent)
  const background = channels(colors.background)
  if (!accent || !background) return []
  const accentLight = luminance(...accent)
  const right = frame.x + frame.width
  const bottom = frame.y + frame.height
  const sides = [
    { visible: frame.y === outline.y, horizontal: true, at: frame.y, row: 0, column: 0 },
    { visible: bottom === outline.y + outline.height, horizontal: true, at: bottom, row: samples - 1, column: 0 },
    { visible: frame.x === outline.x, horizontal: false, at: frame.x, row: 0, column: 0 },
    { visible: right === outline.x + outline.width, horizontal: false, at: right, row: 0, column: samples - 1 },
  ]
  const segments: { points: number[]; color: string }[] = []
  for (const side of sides) {
    if (!side.visible) continue
    for (let sample = 0; sample < samples; sample += 1) {
      const row = side.horizontal ? side.row : sample
      const column = side.horizontal ? sample : side.column
      const index = (row * samples + column) * 4
      const alpha = (pixels[index + 3] / 255) * opacity
      if (alpha === 0) continue
      const light = luminance(
        pixels[index] * alpha + background[0] * (1 - alpha),
        pixels[index + 1] * alpha + background[1] * (1 - alpha),
        pixels[index + 2] * alpha + background[2] * (1 - alpha),
      )
      if (contrast(light, accentLight) >= contrastThreshold) continue
      const color = contrast(light, 0) > contrast(light, 1) ? darkLine : lightLine
      const origin = side.horizontal ? frame.x : frame.y
      const step = (side.horizontal ? frame.width : frame.height) / samples
      const start = origin + sample * step
      const end = start + step
      const points = side.horizontal ? [start, side.at, end, side.at] : [side.at, start, side.at, end]
      segments.push({ points, color })
    }
  }
  return segments
}
