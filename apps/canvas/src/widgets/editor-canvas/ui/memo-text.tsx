import type Konva from "konva"
import { useCallback, useMemo } from "react"
import { Shape, Text } from "react-konva"

import { layoutStyledMemoLines, memoLineCapacity, type Rect } from "@/entities/project"

import type { CanvasPaint } from "./canvas-paint"

const minimumBoldOffset = 0.25
const boldOffsetRatio = 0.025
const codeHeightFactor = 1.25

export type MemoTextProps = {
  rect: Rect
  body: string
  hint: boolean
  fontSize: number
  typography: CanvasPaint["memo"]
  fill: string
  syntaxMarker?: string
  codeSurface?: string
}

let measurement: CanvasRenderingContext2D | null | undefined

function getMeasurement() {
  if (measurement === undefined) {
    const canvas = document.createElement("canvas")
    canvas.width = 1
    canvas.height = 1
    measurement = canvas.getContext("2d")
  }
  return measurement
}

export function MemoText({
  rect,
  body,
  hint,
  fontSize,
  typography,
  fill,
  syntaxMarker,
  codeSurface,
}: MemoTextProps) {
  const { x, y, width, height } = rect
  const { fontFamily, lineHeightRatio } = typography
  const maxLines = memoLineCapacity(height, fontSize, lineHeightRatio)
  const resolvedSyntaxMarker = syntaxMarker ?? fill
  const resolvedCodeSurface = codeSurface ?? "transparent"

  const styledLayout = useMemo(() => {
    if (hint) return undefined
    const context = getMeasurement()
    if (!context) return undefined
    return layoutStyledMemoLines(
      context,
      body,
      { width, maxLines },
      { fontFamily, fontSize, lineHeightRatio },
    )
  }, [body, hint, width, maxLines, fontFamily, fontSize, lineHeightRatio])

  const drawStyledMemo = useCallback((ctx: Konva.Context) => {
    if (!styledLayout) return
    const boldOffset = Math.max(minimumBoldOffset, fontSize * boldOffsetRatio)
    const codeHeight = Math.min(styledLayout.lineHeight, fontSize * codeHeightFactor)
    ctx.beginPath()
    ctx.rect(0, 0, width, height)
    ctx.clip()
    ctx.font = styledLayout.font
    ctx.textBaseline = "top"
    styledLayout.lines.forEach((line, lineIndex) => {
      const lineY = lineIndex * styledLayout.lineHeight
      for (const segment of line.segments) {
        if ((segment.kind === "code") && (segment.width > 0)) {
          ctx.fillStyle = resolvedCodeSurface
          ctx.fillRect(segment.x, lineY, segment.width, codeHeight)
        }
        const isBold = (line.kind === "heading") || (segment.kind === "strong")
        ctx.fillStyle = segment.kind === "marker" ? resolvedSyntaxMarker : fill
        if (isBold) {
          ctx.fillText(segment.text, segment.x - boldOffset, lineY)
          ctx.fillText(segment.text, segment.x, lineY)
          ctx.fillText(segment.text, segment.x + boldOffset, lineY)
        } else {
          ctx.fillText(segment.text, segment.x, lineY)
        }
      }
    })
  }, [styledLayout, fontSize, width, height, resolvedCodeSurface, resolvedSyntaxMarker, fill])

  if (hint || (!styledLayout)) {
    return (
      <Text
        x={x}
        y={y}
        width={width}
        height={height}
        text={body}
        wrap="word"
        fill={fill}
        fontFamily={fontFamily}
        fontSize={fontSize}
        lineHeight={lineHeightRatio}
        verticalAlign={hint ? "middle" : "top"}
        listening={false}
      />
    )
  }

  return (
    <Shape
      listening={false}
      x={x}
      y={y}
      width={width}
      height={height}
      sceneFunc={drawStyledMemo}
    />
  )
}
