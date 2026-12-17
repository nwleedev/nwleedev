const hexColor = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/iu
const shortHexColor = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/iu
const contrastOffset = 0.05
const fallbackBackground = "#FFFCF8"
const darkInk = "#161416"
const lightInk = "#F4F2EE"
const blackInk = "#000000"
const whiteInk = "#FFFFFF"
const minimumTextContrast = 4.5

export type SurfaceContrastPalette = {
  foreground: string
  syntaxMarker: string
  codeSurface: string
  scrollThumbRest: string
  scrollThumbActive: string
}

export function hexChannels(color: string) {
  const match = hexColor.exec(color)
  if (match) return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)] as const
}

function linear(channel: number) {
  const value = channel / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(red: number, green: number, blue: number) {
  return (0.2126 * linear(red)) + ((0.7152 * linear(green)) + (0.0722 * linear(blue)))
}

export function contrastRatio(first: number, second: number) {
  return (Math.max(first, second) + contrastOffset) / (Math.min(first, second) + contrastOffset)
}

export function normalizeHexColor(input: string): string | undefined {
  const trimmed = input.trim()
  const fullMatch = hexColor.exec(trimmed)
  if (fullMatch) return `#${fullMatch[1]}${fullMatch[2]}${fullMatch[3]}`.toUpperCase()
  const shortMatch = shortHexColor.exec(trimmed)
  if (shortMatch) {
    const red = shortMatch[1]
    const green = shortMatch[2]
    const blue = shortMatch[3]
    return `#${red}${red}${green}${green}${blue}${blue}`.toUpperCase()
  }
  return undefined
}

function channelHex(value: number) {
  const clamped = Math.max(0, Math.min(255, Math.round(value)))
  return clamped.toString(16).padStart(2, "0").toUpperCase()
}

function mixChannels(
  base: readonly [number, number, number],
  target: readonly [number, number, number],
  weight: number,
) {
  const inverse = 1 - weight
  const red = (base[0] * inverse) + (target[0] * weight)
  const green = (base[1] * inverse) + (target[1] * weight)
  const blue = (base[2] * inverse) + (target[2] * weight)
  return `#${channelHex(red)}${channelHex(green)}${channelHex(blue)}`
}

function luminanceOf(color: string) {
  const channels = hexChannels(color)
  if (!channels) return 0
  return relativeLuminance(channels[0], channels[1], channels[2])
}

const darkInkLuminance = luminanceOf(darkInk)
const lightInkLuminance = luminanceOf(lightInk)
const blackInkLuminance = luminanceOf(blackInk)
const whiteInkLuminance = luminanceOf(whiteInk)

function selectForeground(backgroundLuminance: number) {
  const darkContrast = contrastRatio(backgroundLuminance, darkInkLuminance)
  const lightContrast = contrastRatio(backgroundLuminance, lightInkLuminance)
  const preferDark = darkContrast >= lightContrast
  const preferredContrast = preferDark ? darkContrast : lightContrast
  if (preferredContrast >= minimumTextContrast) {
    return { color: preferDark ? darkInk : lightInk, isDarkInk: preferDark }
  }
  const blackContrast = contrastRatio(backgroundLuminance, blackInkLuminance)
  const whiteContrast = contrastRatio(backgroundLuminance, whiteInkLuminance)
  const useBlack = blackContrast >= whiteContrast
  return { color: useBlack ? blackInk : whiteInk, isDarkInk: useBlack }
}

export function deriveSurfaceContrastPalette(backgroundHex: string): SurfaceContrastPalette {
  const normalized = normalizeHexColor(backgroundHex) ?? fallbackBackground
  const bgChannels: readonly [number, number, number] = hexChannels(normalized) ?? [255, 252, 248]
  const bgLuminance = relativeLuminance(bgChannels[0], bgChannels[1], bgChannels[2])
  const { color: foreground, isDarkInk } = selectForeground(bgLuminance)
  const fgChannels: readonly [number, number, number] = hexChannels(foreground) ?? [22, 20, 22]
  const codeOpacity = isDarkInk ? 9 : 14
  return {
    foreground,
    syntaxMarker: mixChannels(bgChannels, fgChannels, 0.76),
    codeSurface: `rgb(${fgChannels[0]} ${fgChannels[1]} ${fgChannels[2]} / ${codeOpacity}%)`,
    scrollThumbRest: mixChannels(bgChannels, fgChannels, 0.48),
    scrollThumbActive: mixChannels(bgChannels, fgChannels, 0.74),
  }
}
