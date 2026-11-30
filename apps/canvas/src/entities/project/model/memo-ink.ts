import { contrastRatio, hexChannels, relativeLuminance } from "@/shared/color"

import { defaultMemoBackgroundColor } from "./records"

const minimumTextContrast = 4.5
const lightInk = "#FFFDFA"
const darkInk = "#000000"

function luminance(color: string) {
  const channels = hexChannels(color)
  return channels && relativeLuminance(...channels)
}

const lightLuminance = luminance(lightInk) ?? 1

export function memoInk(backgroundColor = defaultMemoBackgroundColor, preferredInk: string) {
  const background = luminance(backgroundColor)
  if (background === undefined) return preferredInk

  const preferred = luminance(preferredInk)
  if (preferred === undefined || contrastRatio(background, preferred) >= minimumTextContrast) return preferredInk

  return contrastRatio(background, lightLuminance) > contrastRatio(background, 0) ? lightInk : darkInk
}
