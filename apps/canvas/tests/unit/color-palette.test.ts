import { describe, expect, it } from "vitest"

import {
  contrastRatio,
  deriveSurfaceContrastPalette,
  hexChannels,
  normalizeHexColor,
  relativeLuminance,
} from "@/shared/color"

function luminance(hex: string) {
  const channels = hexChannels(hex)
  expect(channels).toBeDefined()
  if (!channels) return 0
  return relativeLuminance(channels[0], channels[1], channels[2])
}

describe("normalizeHexColor", () => {
  it("expands 3-digit hex values to uppercase 6-digit hex", () => {
    expect(normalizeHexColor("#abc")).toBe("#AABBCC")
    expect(normalizeHexColor("#0f8")).toBe("#00FF88")
  })

  it("uppercases 6-digit hex values and trims surrounding whitespace", () => {
    expect(normalizeHexColor("#1a2b3c")).toBe("#1A2B3C")
    expect(normalizeHexColor("  #ff00aa  ")).toBe("#FF00AA")
    expect(normalizeHexColor("\t#3c9\n")).toBe("#33CC99")
  })

  it("returns undefined for invalid hex strings", () => {
    const invalidInputs = ["abc", "#12", "#1234", "#12345", "#1234567", "#GGGGGG", "", "   "]
    for (const value of invalidInputs) {
      expect(normalizeHexColor(value)).toBeUndefined()
    }
  })
})

describe("deriveSurfaceContrastPalette", () => {
  const backgrounds = [
    "#FFFCF8",
    "#FFF5B8",
    "#808080",
    "#EE5165",
    "#2E7D32",
    "#09080A",
    "#1E293B",
  ] as const

  it("picks foreground ink with WCAG contrast ratio of at least 4.5 across light, mid-tone, and dark surfaces", () => {
    for (const background of backgrounds) {
      const palette = deriveSurfaceContrastPalette(background)
      const ratio = contrastRatio(luminance(background), luminance(palette.foreground))
      expect(ratio).toBeGreaterThanOrEqual(4.5)
    }
  })

  it("derives scrollbar thumb colors with visible rest contrast and strictly higher active contrast", () => {
    for (const background of backgrounds) {
      const palette = deriveSurfaceContrastPalette(background)
      const bgLuminance = luminance(background)
      const restContrast = contrastRatio(bgLuminance, luminance(palette.scrollThumbRest))
      const activeContrast = contrastRatio(bgLuminance, luminance(palette.scrollThumbActive))
      expect(restContrast).toBeGreaterThanOrEqual(1.5)
      expect(activeContrast).toBeGreaterThan(restContrast)
    }
  })

  it("derives syntax marker hex, translucent rgb code surface, and falls back on invalid background", () => {
    const validPalette = deriveSurfaceContrastPalette("#09080A")
    expect(normalizeHexColor(validPalette.syntaxMarker)).toBe(validPalette.syntaxMarker)
    expect(validPalette.codeSurface.startsWith("rgb(")).toBe(true)

    const fallbackPalette = deriveSurfaceContrastPalette("not-a-color")
    expect(fallbackPalette).toEqual(deriveSurfaceContrastPalette("#FFFCF8"))
  })
})
