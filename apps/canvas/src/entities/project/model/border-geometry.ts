import type { Rect } from "./geometry"
import { defaultBorderStyle, type BorderStyle } from "./records"

export const badgeHeight = 26
export const badgeFontSize = 14
export const badgeGap = 8
export const badgePaddingX = 10
export const badgeMinimumWidth = 28
export const badgeMaxWidth = 300
export const badgeCharacterWidth = 9

const badgeWideCodePoint = 0x1100
const badgeWideCharacterScale = 1.75
const badgeEllipsis = "\u2026"
const badgeGraphemes = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
  : undefined

function estimateCharacterWidth(character: string): number {
  const codePoint = character.codePointAt(0) ?? 0
  return codePoint >= badgeWideCodePoint
    ? badgeWideCharacterScale * badgeCharacterWidth
    : badgeCharacterWidth
}

function estimateTextWidth(text: string): number {
  let width = 0
  for (const character of text) {
    width += estimateCharacterWidth(character)
  }
  return width
}

function splitGraphemes(text: string): string[] {
  if (!badgeGraphemes) return Array.from(text)
  const segments: string[] = []
  for (const part of badgeGraphemes.segment(text)) {
    segments.push(part.segment)
  }
  return segments
}

export function resolveBorderStyle(border: BorderStyle | undefined): BorderStyle {
  return border ?? { ...defaultBorderStyle }
}

export function effectiveWorldStroke(borderWidth: number, scale: number, pixelRatio = 1): number {
  return Math.max(borderWidth, 1 / Math.max(scale * pixelRatio, 1e-6))
}

export function borderInsetRect(
  frame: Rect,
  strokeWidth: number,
): { rect: Rect; strokeWidth: number; filled: boolean } {
  const emptyFrame = (frame.width <= 0) || (frame.height <= 0)
  if ((strokeWidth <= 0) || emptyFrame) {
    return { rect: frame, strokeWidth: 0, filled: false }
  }
  const doubleStroke = strokeWidth * 2
  if ((frame.width <= doubleStroke) || (frame.height <= doubleStroke)) {
    return { rect: frame, strokeWidth: 0, filled: true }
  }
  const inset = strokeWidth / 2
  return {
    rect: {
      x: frame.x + inset,
      y: frame.y + inset,
      width: frame.width - strokeWidth,
      height: frame.height - strokeWidth,
    },
    strokeWidth,
    filled: false,
  }
}

export function borderOutsetRect(frame: Rect, strokeWidth: number): Rect {
  const outset = strokeWidth / 2
  return {
    x: frame.x - outset,
    y: frame.y - outset,
    width: frame.width + strokeWidth,
    height: frame.height + strokeWidth,
  }
}

export function borderOuterBounds(frame: Rect, strokeWidth: number): Rect {
  const doubleStroke = strokeWidth * 2
  return {
    x: frame.x - strokeWidth,
    y: frame.y - strokeWidth,
    width: frame.width + doubleStroke,
    height: frame.height + doubleStroke,
  }
}

export function estimateBadgeWidth(label: string): number {
  const width = (badgePaddingX * 2) + estimateTextWidth(label)
  return Math.max(badgeMinimumWidth, Math.ceil(width))
}

export function truncateBadgeLabel(
  label: string,
  maxTextWidth: number,
  measureText?: (text: string) => number,
): string {
  const invalidLimit = !(maxTextWidth > 0)
  if (invalidLimit || (label.length === 0)) return ""
  const measure = measureText ?? estimateTextWidth
  if (measure(label) <= maxTextWidth) return label
  if (measure(badgeEllipsis) > maxTextWidth) return ""

  let prefix = ""
  for (const grapheme of splitGraphemes(label)) {
    const candidate = prefix + grapheme
    if (measure(candidate + badgeEllipsis) > maxTextWidth) break
    prefix = candidate
  }
  return prefix + badgeEllipsis
}

export function outsideBadgeRect(
  anchor: Rect,
  label: string,
  measuredWidth?: number,
  maxWidth = badgeMaxWidth,
): Rect {
  const rawWidth = measuredWidth ?? estimateBadgeWidth(label)
  const cappedMax = Math.max(0, maxWidth)
  const clampedWidth = Math.min(rawWidth, cappedMax)
  const width = cappedMax < badgeMinimumWidth
    ? clampedWidth
    : Math.max(badgeMinimumWidth, clampedWidth)
  const topEdge = anchor.y - badgeGap
  return {
    x: anchor.x,
    y: topEdge - badgeHeight,
    width,
    height: badgeHeight,
  }
}

export function groupOuterBounds(
  contentBounds: Rect,
  border: BorderStyle | undefined,
  effectiveStroke?: number,
): Rect {
  const resolved = resolveBorderStyle(border)
  const stroke = effectiveStroke ?? resolved.width
  if (!resolved.enabled || (stroke <= 0)) return contentBounds
  return borderOuterBounds(contentBounds, stroke)
}

export function groupOuterBadgeRect(
  contentBounds: Rect,
  border: BorderStyle | undefined,
  label: string,
  effectiveStroke?: number,
  measuredWidth?: number,
  maxWidth = badgeMaxWidth,
): Rect {
  const outer = groupOuterBounds(contentBounds, border, effectiveStroke)
  return outsideBadgeRect(outer, label, measuredWidth, maxWidth)
}
