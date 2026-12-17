import assert from "node:assert/strict"
import { test } from "vitest"

import {
  layoutMemoLines,
  layoutStyledMemoLines,
  tokenizeMarkdown,
  type StyledMemoLine,
  type StyledMemoSegment,
} from "@/entities/project"

function createMeasurementContext(charWidth = 8) {
  let currentFont = ""
  const assignedFonts: string[] = []
  const context = {
    get font() {
      return currentFont
    },
    set font(value: string) {
      currentFont = value
      assignedFonts.push(value)
    },
    measureText(text: string): TextMetrics {
      const width = Array.from(text).length * charWidth
      return { width } as TextMetrics
    },
  }
  return { context, assignedFonts }
}

const defaultStyle = {
  fontFamily: "system-ui, sans-serif",
  fontSize: 16,
  lineHeightRatio: 1,
}

function assertLineGeometry(
  line: StyledMemoLine,
  measure: (text: string) => number,
) {
  let expectedX = 0
  let joinedText = ""
  for (const segment of line.segments) {
    assert.equal(segment.lineKind, line.kind)
    assert.equal(segment.x, expectedX)
    assert.equal(segment.width, measure(segment.text))
    expectedX += segment.width
    joinedText += segment.text
  }
  assert.equal(joinedText, line.text)
}

test("layoutStyledMemoLines preserves heading, strong, inline code, and escape token geometry", () => {
  const body = "# 제목\n본문 **강조** `code` \\*문자\\*"
  const charWidth = 10
  const measure = (text: string) => Array.from(text).length * charWidth
  const styledMeasure = createMeasurementContext(charWidth)
  const plainMeasure = createMeasurementContext(charWidth)

  const styled = layoutStyledMemoLines(
    styledMeasure.context,
    body,
    { width: 400, maxLines: 10 },
    defaultStyle,
  )
  const plain = layoutMemoLines(
    plainMeasure.context,
    body,
    { width: 400, maxLines: 10 },
    defaultStyle,
  )

  assert.equal(styled.font, plain.font)
  assert.equal(styled.font.includes("bold"), false)
  assert.equal(styled.font.includes("700"), false)
  assert.deepEqual(styledMeasure.assignedFonts, plainMeasure.assignedFonts)
  assert.deepEqual(styled.lines.map((line) => line.text), plain.lines)
  assert.equal(styled.clipped, false)

  const [headingLine, contentLine] = styled.lines
  assert.equal(headingLine.kind, "heading")
  assert.deepEqual(
    headingLine.segments.map((segment: StyledMemoSegment) => ({ kind: segment.kind, text: segment.text })),
    [
      { kind: "marker", text: "# " },
      { kind: "text", text: "제목" },
    ],
  )
  assertLineGeometry(headingLine, measure)

  assert.equal(contentLine.kind, "paragraph")
  const tokenized = tokenizeMarkdown("본문 **강조** `code` \\*문자\\*")[0]
  assert.deepEqual(
    contentLine.segments.map((segment) => ({ kind: segment.kind, text: segment.text })),
    tokenized.tokens.map((token) => ({ kind: token.kind, text: token.text })),
  )
  assert.equal(contentLine.segments.some((segment) => segment.kind === "strong"), true)
  assert.equal(contentLine.segments.some((segment) => segment.kind === "code"), true)
  assert.equal(contentLine.segments.some((segment) => segment.kind === "escape"), true)
  assertLineGeometry(contentLine, measure)
})

test("layoutStyledMemoLines splits wrapped strong tokens across line boundaries identically to layoutMemoLines", () => {
  const body = "앞 **긴 강조 텍스트** 뒤"
  const charWidth = 10
  const measure = (text: string) => Array.from(text).length * charWidth
  const styledMeasure = createMeasurementContext(charWidth)
  const plainMeasure = createMeasurementContext(charWidth)

  const styled = layoutStyledMemoLines(
    styledMeasure.context,
    body,
    { width: 80, maxLines: 10 },
    defaultStyle,
  )
  const plain = layoutMemoLines(
    plainMeasure.context,
    body,
    { width: 80, maxLines: 10 },
    defaultStyle,
  )

  assert.equal(styled.clipped, plain.clipped)
  assert.deepEqual(styled.lines.map((line) => line.text), plain.lines)
  assert.ok(styled.lines.length >= 2)

  const strongLines = styled.lines.filter((line) =>
    line.segments.some((segment) => segment.kind === "strong"),
  )
  assert.ok(strongLines.length >= 2)

  for (const line of styled.lines) {
    assertLineGeometry(line, measure)
  }

  const allStrongText = styled.lines
    .flatMap((line) => line.segments)
    .filter((segment) => segment.kind === "strong")
    .map((segment) => segment.text)
    .join(" ")
  assert.equal(allStrongText.startsWith("**긴"), true)
  assert.equal(allStrongText.endsWith("텍스트**"), true)
})
