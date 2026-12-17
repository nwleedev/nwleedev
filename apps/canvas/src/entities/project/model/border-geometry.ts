import type { Rect } from "./geometry"
import { defaultBorderStyle, type BorderStyle } from "./records"

export const badgeHeight = 20
export const badgeGap = 6
export const badgePaddingX = 8
export const badgeMinimumWidth = 22
export const badgeCharacterWidth = 7.5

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
  if (strokeWidth <= 0 || frame.width <= 0 || frame.height <= 0) {
    return { rect: frame, strokeWidth: 0, filled: false }
  }
  if (frame.width <= strokeWidth * 2 || frame.height <= strokeWidth * 2) {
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
  return {
    x: frame.x - strokeWidth,
    y: frame.y - strokeWidth,
    width: frame.width + strokeWidth * 2,
    height: frame.height + strokeWidth * 2,
  }
}

export function estimateBadgeWidth(label: string): number {
  let width = badgePaddingX * 2
  for (const character of label) {
    const codePoint = character.codePointAt(0) ?? 0
    width += codePoint >= 0x1100 ? 1.75 * badgeCharacterWidth : badgeCharacterWidth
  }
  return Math.max(badgeMinimumWidth, Math.ceil(width))
}

export function outsideBadgeRect(anchor: Rect, label: string, measuredWidth?: number): Rect {
  return {
    x: anchor.x,
    y: anchor.y - badgeGap - badgeHeight,
    width: measuredWidth ?? estimateBadgeWidth(label),
    height: badgeHeight,
  }
}
