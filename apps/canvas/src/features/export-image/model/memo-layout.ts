import { defaultMemoFontSize, memoTextRect, type Rect } from "@/entities/project"
import { overlapsOutput } from "@/shared/export"

import { selectionOverlap } from "./selection-mask"
import type { ExportRequest, MemoTypography, Region } from "./request"

const measurementSize = 1
const graphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : undefined
const breakSpace = /^[ \t]$/u
const leadingBreakSpace = /^[ \t]+/u
const trailingBreakSpace = /[ \t]+$/u
const nonBreakSpaceContent = /[^ \t]/u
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

function* wrapParagraph(context: Pick<OffscreenCanvasRenderingContext2D, "measureText">, paragraph: string, width: number) {
  let line = ""
  let softBreak = 0
  let wrapped = false
  for (const part of graphemes?.segment(paragraph) ?? paragraph) {
    const character = typeof part === "string" ? part : part.segment
    const isSpace = breakSpace.test(character)
    if (isSpace && !line && wrapped) continue
    if (line && context.measureText(line + character).width > width) {
      const end = isSpace ? line.length : softBreak || line.length
      yield line.slice(0, end).replace(trailingBreakSpace, "")
      wrapped = true
      line = line.slice(end).replace(leadingBreakSpace, "")
      softBreak = 0
      if (isSpace) continue
      if (line && context.measureText(line + character).width > width) {
        yield line
        line = ""
      }
    }
    line += character
    if ((isSpace && nonBreakSpaceContent.test(line)) || character === "-") softBreak = line.length
  }
  if (line || !wrapped) yield line
}

function* memoLines(context: Pick<OffscreenCanvasRenderingContext2D, "measureText">, body: string, width: number) {
  for (const paragraph of body.split(/\r\n?|\n/u)) yield* wrapParagraph(context, paragraph, width)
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
  const lineHeight = fontSize * (Number.isFinite(lineHeightRatio) && lineHeightRatio > 0 ? lineHeightRatio : 1)
  const fontFamily = typography?.fontFamily || "Arial, sans-serif"
  const font = `${fontSize}px ${fontFamily}`
  context.font = font
  const body = format === "svg" ? svgMemoBody(memo.body) : memo.body
  const maxLines = Math.floor(textBox.height / lineHeight)
  const lines: string[] = []
  if (textBox.width > 0) {
    for (const line of memoLines(context, body, textBox.width)) {
      lines.push(line)
      if (lines.length > maxLines) break
    }
  }
  const clipped = !!body && (textBox.width === 0 || lines.length > maxLines ||
    lines.some((line) => context.measureText(line).width > textBox.width))
  return { textBox, lines: lines.slice(0, maxLines), clipped, font, fontFamily, fontSize, lineHeight }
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
