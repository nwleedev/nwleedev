const hexColor = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/iu
const contrastOffset = 0.05

export function hexChannels(color: string) {
  const match = hexColor.exec(color)
  if (match) return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)] as const
}

function linear(channel: number) {
  const value = channel / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(red: number, green: number, blue: number) {
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

export function contrastRatio(first: number, second: number) {
  return (Math.max(first, second) + contrastOffset) / (Math.min(first, second) + contrastOffset)
}
