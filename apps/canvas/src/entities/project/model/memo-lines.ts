import { LineBreaker } from "linebreak"

import type { Size } from "./geometry"

type TextMeasurement = Pick<OffscreenCanvasRenderingContext2D, "font" | "measureText">
type MemoTextStyle = { fontFamily: string; fontSize: number; lineHeightRatio: number }

const graphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : undefined
const breakSpace = /^[ \t]$/u
const leadingBreakSpace = /^[ \t]+/u
const trailingBreakSpace = /[ \t]+$/u
const nonBreakSpaceContent = /[^ \t]/u
const explicitLineBreak = /\r\n?|\n/u

function* wrapParagraph(context: TextMeasurement, paragraph: string, width: number) {
  const breaker = new LineBreaker(paragraph)
  let opportunity = breaker.nextBreak()
  let sourceOffset = 0
  let line = ""
  let softBreak = 0
  let wrapped = false

  for (const part of graphemes?.segment(paragraph) ?? paragraph) {
    const character = typeof part === "string" ? part : part.segment
    while (opportunity && opportunity.position <= sourceOffset) {
      if (opportunity.position === sourceOffset && nonBreakSpaceContent.test(line)) softBreak = line.length
      opportunity = breaker.nextBreak()
    }
    sourceOffset += character.length
    const isSpace = breakSpace.test(character)
    if (isSpace && !line && wrapped) continue
    if (line && context.measureText(line + character).width > width) {
      const end = isSpace ? line.length : (softBreak || line.length)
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
  }

  if (line || !wrapped) yield line
}

function* memoLines(context: TextMeasurement, body: string, width: number) {
  for (const paragraph of body.split(explicitLineBreak)) yield* wrapParagraph(context, paragraph, width)
}

export function layoutMemoLines(
  context: TextMeasurement,
  body: string,
  { width, height }: Size,
  { fontFamily, fontSize, lineHeightRatio }: MemoTextStyle,
) {
  const ratio = Number.isFinite(lineHeightRatio) && lineHeightRatio > 0 ? lineHeightRatio : 1
  const lineHeight = fontSize * ratio
  const font = `${fontSize}px ${fontFamily}`
  context.font = font
  const maxLines = Math.floor(height / lineHeight)
  const lines: string[] = []
  if (width > 0) {
    for (const line of memoLines(context, body, width)) {
      lines.push(line)
      if (lines.length > maxLines) break
    }
  }
  const clipped = Boolean(body) && (width === 0 || lines.length > maxLines ||
    lines.some((line) => context.measureText(line).width > width))
  return { lines: lines.slice(0, maxLines), clipped, font, lineHeight }
}
