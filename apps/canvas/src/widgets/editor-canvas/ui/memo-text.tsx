import { useMemo } from "react"
import { Text } from "react-konva"

import { layoutMemoLines, memoLineCapacity, type Rect } from "@/entities/project"

import type { CanvasPaint } from "./canvas-paint"

type MemoTextProps = {
  rect: Rect
  body: string
  hint: boolean
  fontSize: number
  typography: CanvasPaint["memo"]
  fill: string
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

export function MemoText({ rect, body, hint, fontSize, typography, fill }: MemoTextProps) {
  const { x, y, width, height } = rect
  const { fontFamily, lineHeightRatio } = typography
  const maxLines = memoLineCapacity(height, fontSize, lineHeightRatio)
  const text = useMemo(() => {
    if (hint) return undefined
    const context = getMeasurement()
    return context && layoutMemoLines(context, body, { width, maxLines }, { fontFamily, fontSize, lineHeightRatio })
      .lines.join("\n")
  }, [body, hint, width, maxLines, fontFamily, fontSize, lineHeightRatio])

  return <Text x={x} y={y} width={width} height={height}
    text={text ?? body} wrap={text == null ? "word" : "none"}
    fill={fill} fontFamily={fontFamily} fontSize={fontSize} lineHeight={lineHeightRatio}
    verticalAlign={hint ? "middle" : "top"} listening={false} />
}
