import { defaultMemoFontSize, memoTextRect, type Rect } from "@/entities/project"
import { overlapsOutput } from "@/shared/export"

import { selectionOverlap } from "./selection-mask"
import type { ExportRequest, Region } from "./request"

const memoLineHeightRatio = 14 / 12
const measurementSize = 1

function memoLines(context: Pick<OffscreenCanvasRenderingContext2D, "measureText">, body: string, width: number) {
  const lines: string[] = []
  for (const paragraph of body.split("\n")) {
    let line = ""
    for (const character of paragraph) {
      const next = line + character
      if (line && context.measureText(next).width > width) {
        lines.push(line)
        line = character
      } else line = next
    }
    lines.push(line)
  }
  return lines
}

export function layoutMemo(context: Pick<OffscreenCanvasRenderingContext2D, "font" | "measureText">, memo: { rect: Rect; body: string; fontSize?: number }) {
  const textBox = memoTextRect(memo.rect)
  const fontSize = memo.fontSize ?? defaultMemoFontSize
  const lineHeight = Math.round(fontSize * memoLineHeightRatio)
  context.font = `${fontSize}px Arial, sans-serif`
  const lines = textBox.width > 0 ? memoLines(context, memo.body, textBox.width) : []
  const maxLines = Math.floor(textBox.height / lineHeight)
  const clipped = !!memo.body && (textBox.width === 0 || lines.length > maxLines ||
    lines.some((line) => context.measureText(line).width > textBox.width))
  return { textBox, lines: lines.slice(0, maxLines), clipped, fontSize, lineHeight }
}

export function hasClippedMemo(images: ExportRequest["images"], bounds: Rect, region?: Region) {
  const memos = images.flatMap(({ memo }) =>
    memo?.body && overlapsOutput(bounds, memo.rect) ? [memo] : [],
  )
  if (!memos.length) return false
  const canvas = new OffscreenCanvas(measurementSize, measurementSize)
  const context = canvas.getContext("2d")
  if (!context) return false
  const withinSelection = selectionOverlap(bounds, region)
  return memos.some((memo) => layoutMemo(context, memo).clipped && withinSelection(memo.rect))
}
