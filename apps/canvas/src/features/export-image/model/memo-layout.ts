import { defaultMemoFontSize, layoutMemoLines, memoLineCapacity, memoTextRect, type Rect } from "@/entities/project"
import { overlapsOutput } from "@/shared/export"

import { selectionOverlap } from "./selection-mask"
import type { ExportRequest, MemoTypography, Region } from "./request"

const measurementSize = 1
const xmlControlAndNoncharacters = /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu
const xmlWhitespace = new Set(["\t", "\n", "\r"])

function svgMemoBody(body: string) {
  return body.replace(xmlControlAndNoncharacters, (character) => {
    const code = character.charCodeAt(0)
    const isValidControl = (code >= 0x7f) && (code <= 0x9f)
    if (isValidControl || xmlWhitespace.has(character)) return character
    return "\uFFFD"
  })
}

export function layoutMemo(
  context: Pick<OffscreenCanvasRenderingContext2D, "font" | "measureText">,
  memo: { rect: Rect; body: string; fontSize?: number },
  format: ExportRequest["format"],
  typography?: MemoTypography,
) {
  const textBox = memoTextRect(memo.rect)
  const fontSize = memo.fontSize ?? defaultMemoFontSize
  const lineHeightRatio = typography?.lineHeightRatio ?? 1
  const fontFamily = typography?.fontFamily || "Arial, sans-serif"
  const body = format === "svg" ? svgMemoBody(memo.body) : memo.body
  const maxLines = memoLineCapacity(textBox.height, fontSize, lineHeightRatio)
  const layout = layoutMemoLines(context, body, { width: textBox.width, maxLines }, { fontFamily, fontSize, lineHeightRatio })
  return { textBox, fontFamily, fontSize, ...layout }
}

export function hasClippedMemo(
  images: ExportRequest["images"], bounds: Rect, format: ExportRequest["format"], typography: MemoTypography, region?: Region,
) {
  const memos = images.flatMap(({ memo }) =>
    memo?.body && overlapsOutput(bounds, memo.rect) ? [memo] : [],
  )
  if (!memos.length) return false
  const canvas = new OffscreenCanvas(measurementSize, measurementSize)
  const context = canvas.getContext("2d")
  if (!context) return false
  const withinSelection = selectionOverlap(bounds, region)
  return memos.some((memo) => layoutMemo(context, memo, format, typography).clipped && withinSelection(memo.rect))
}
