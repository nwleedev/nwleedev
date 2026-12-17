import {
  defaultMemoFontSize,
  layoutStyledMemoLines,
  memoLineCapacity,
  memoTextRect,
  type Rect,
} from "@/entities/project"

import type { ExportRequest, MemoTypography } from "./request"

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
  const layout = layoutStyledMemoLines(
    context,
    body,
    { width: textBox.width, maxLines },
    { fontFamily, fontSize, lineHeightRatio },
  )
  return {
    textBox,
    fontFamily,
    fontSize,
    lines: layout.lines.map((line) => line.text),
    styledLines: layout.lines,
    clipped: layout.clipped,
    font: layout.font,
    lineHeight: layout.lineHeight,
  }
}
