import { LineBreaker } from "linebreak"

import {
  tokenizeMarkdown,
  type MarkdownLineKind,
  type MarkdownToken,
  type MarkdownTokenKind,
} from "./memo-markdown"

type TextMeasurement = Pick<OffscreenCanvasRenderingContext2D, "font" | "measureText">
type MemoTextStyle = { fontFamily: string; fontSize: number; lineHeightRatio: number }
type MemoLineArea = { width: number; maxLines: number }

export type StyledMemoSegment = {
  kind: MarkdownTokenKind
  lineKind: MarkdownLineKind
  text: string
  x: number
  width: number
}

export type StyledMemoLine = {
  kind: MarkdownLineKind
  segments: readonly StyledMemoSegment[]
  text: string
}

type WrappedLineSpan = {
  text: string
  startOffset: number
  endOffset: number
}

type TokenSpan = {
  kind: MarkdownTokenKind
  start: number
  end: number
}

const graphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : undefined
const breakSpace = /^[ \t]$/u
const leadingBreakSpace = /^[ \t]+/u
const trailingBreakSpace = /[ \t]+$/u
const nonBreakSpaceContent = /[^ \t]/u
const explicitLineBreak = /\r\n?|\n/u

function* wrapParagraphSpans(
  context: TextMeasurement,
  paragraph: string,
  width: number,
): Generator<WrappedLineSpan> {
  const breaker = new LineBreaker(paragraph)
  let opportunity = breaker.nextBreak()
  let sourceOffset = 0
  let line = ""
  let lineStart = 0
  let softBreak = 0
  let wrapped = false

  for (const part of graphemes?.segment(paragraph) ?? paragraph) {
    const character = typeof part === "string" ? part : part.segment
    const charStart = sourceOffset
    while (opportunity && (opportunity.position <= sourceOffset)) {
      const atBoundary = (opportunity.position === sourceOffset) && nonBreakSpaceContent.test(line)
      if (atBoundary) softBreak = line.length
      opportunity = breaker.nextBreak()
    }
    sourceOffset += character.length
    const isSpace = breakSpace.test(character)
    const leadingAfterWrap = !line && wrapped
    if (isSpace && leadingAfterWrap) continue
    const overflows = Boolean(line) && (context.measureText(line + character).width > width)
    if (overflows) {
      const end = isSpace ? line.length : (softBreak || line.length)
      const trimmed = line.slice(0, end).replace(trailingBreakSpace, "")
      yield { text: trimmed, startOffset: lineStart, endOffset: lineStart + trimmed.length }
      wrapped = true
      const remainder = line.slice(end)
      const leadingMatch = leadingBreakSpace.exec(remainder)
      const leadingCount = leadingMatch ? leadingMatch[0].length : 0
      const remainderStart = lineStart + end
      lineStart = remainderStart + leadingCount
      line = remainder.slice(leadingCount)
      softBreak = 0
      if (isSpace) continue
      const remainderOverflows = Boolean(line) && (context.measureText(line + character).width > width)
      if (remainderOverflows) {
        yield { text: line, startOffset: lineStart, endOffset: lineStart + line.length }
        line = ""
      }
    }
    if (!line) {
      lineStart = charStart
    }
    line += character
  }

  if (line || !wrapped) {
    yield { text: line, startOffset: lineStart, endOffset: lineStart + line.length }
  }
}

function buildTokenSpans(tokens: readonly MarkdownToken[]): TokenSpan[] {
  const spans: TokenSpan[] = []
  let offset = 0
  for (const token of tokens) {
    const end = offset + token.text.length
    spans.push({ kind: token.kind, start: offset, end })
    offset = end
  }
  return spans
}

function buildStyledSegments(
  context: TextMeasurement,
  paragraph: string,
  lineKind: MarkdownLineKind,
  tokenSpans: readonly TokenSpan[],
  lineSpan: WrappedLineSpan,
): StyledMemoSegment[] {
  if (lineSpan.startOffset >= lineSpan.endOffset) return []
  const segments: StyledMemoSegment[] = []
  let prefix = ""
  let cursorX = 0

  for (const tokenSpan of tokenSpans) {
    if (tokenSpan.end <= lineSpan.startOffset) continue
    if (tokenSpan.start >= lineSpan.endOffset) break
    const segmentStart = Math.max(tokenSpan.start, lineSpan.startOffset)
    const segmentEnd = Math.min(tokenSpan.end, lineSpan.endOffset)
    if (segmentStart >= segmentEnd) continue
    const text = paragraph.slice(segmentStart, segmentEnd)
    prefix += text
    const nextX = context.measureText(prefix).width
    const width = Math.max(0, nextX - cursorX)
    segments.push({
      kind: tokenSpan.kind,
      lineKind,
      text,
      x: cursorX,
      width,
    })
    cursorX = Math.max(cursorX, nextX)
  }

  return segments
}

function* memoLines(context: TextMeasurement, body: string, width: number) {
  for (const paragraph of body.split(explicitLineBreak)) {
    for (const span of wrapParagraphSpans(context, paragraph, width)) {
      yield span.text
    }
  }
}

function* styledMemoLines(
  context: TextMeasurement,
  body: string,
  width: number,
): Generator<StyledMemoLine> {
  for (const paragraph of body.split(explicitLineBreak)) {
    const [markdownLine] = tokenizeMarkdown(paragraph)
    const tokenSpans = buildTokenSpans(markdownLine.tokens)
    for (const lineSpan of wrapParagraphSpans(context, paragraph, width)) {
      yield {
        kind: markdownLine.kind,
        segments: buildStyledSegments(context, paragraph, markdownLine.kind, tokenSpans, lineSpan),
        text: lineSpan.text,
      }
    }
  }
}

function memoLineHeight(fontSize: number, lineHeightRatio: number) {
  const validRatio = Number.isFinite(lineHeightRatio) && (lineHeightRatio > 0)
  const ratio = validRatio ? lineHeightRatio : 1
  return fontSize * ratio
}

export function memoLineCapacity(height: number, fontSize: number, lineHeightRatio: number) {
  return Math.floor(height / memoLineHeight(fontSize, lineHeightRatio))
}

export function layoutMemoLines(
  context: TextMeasurement,
  body: string,
  { width, maxLines }: MemoLineArea,
  { fontFamily, fontSize, lineHeightRatio }: MemoTextStyle,
) {
  const lineHeight = memoLineHeight(fontSize, lineHeightRatio)
  const font = `${fontSize}px ${fontFamily}`
  context.font = font
  const lines: string[] = []
  if (width > 0) {
    for (const line of memoLines(context, body, width)) {
      lines.push(line)
      if (lines.length > maxLines) break
    }
  }
  const exceedsLimit = (width <= 0) || (lines.length > maxLines)
  const overflowsWidth = lines.some((line) => context.measureText(line).width > width)
  const clipped = Boolean(body) && (exceedsLimit || overflowsWidth)
  return { lines: lines.slice(0, maxLines), clipped, font, lineHeight }
}

export function layoutStyledMemoLines(
  context: TextMeasurement,
  body: string,
  { width, maxLines }: MemoLineArea,
  { fontFamily, fontSize, lineHeightRatio }: MemoTextStyle,
): { lines: StyledMemoLine[]; clipped: boolean; font: string; lineHeight: number } {
  const lineHeight = memoLineHeight(fontSize, lineHeightRatio)
  const font = `${fontSize}px ${fontFamily}`
  context.font = font
  const lines: StyledMemoLine[] = []
  if (width > 0) {
    for (const line of styledMemoLines(context, body, width)) {
      lines.push(line)
      if (lines.length > maxLines) break
    }
  }
  const exceedsLimit = (width <= 0) || (lines.length > maxLines)
  const overflowsWidth = lines.some((line) => context.measureText(line.text).width > width)
  const clipped = Boolean(body) && (exceedsLimit || overflowsWidth)
  return { lines: lines.slice(0, maxLines), clipped, font, lineHeight }
}
