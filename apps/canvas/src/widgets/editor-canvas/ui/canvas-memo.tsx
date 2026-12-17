import { memo } from "react"
import { Group, Rect } from "react-konva"

import {
  defaultMemoBackgroundColor,
  defaultMemoFontSize,
  memoTextRect,
  type Memo,
} from "@/entities/project"
import { deriveSurfaceContrastPalette } from "@/shared/color"

import type { CanvasPaint } from "./canvas-paint"
import { MemoText } from "./memo-text"

export type CanvasMemoProps = {
  memo: Memo
  body: string
  editing: boolean
  selected: boolean
  paint: CanvasPaint
  onEdit?: (memoId: string) => void
}

function sameCanvasMemo(previous: CanvasMemoProps, next: CanvasMemoProps) {
  if ((previous.body !== next.body) || (previous.editing !== next.editing)) return false
  if ((previous.selected !== next.selected) || (previous.paint !== next.paint)) return false
  if (previous.onEdit !== next.onEdit) return false
  const left = previous.memo
  const right = next.memo
  if (left.id !== right.id) return false
  if ((left.x !== right.x) || (left.y !== right.y)) return false
  if ((left.width !== right.width) || (left.height !== right.height)) return false
  return (left.fontSize === right.fontSize) && (left.backgroundColor === right.backgroundColor)
}

export const CanvasMemo = memo(function CanvasMemo({
  memo: note,
  body,
  editing,
  selected,
  paint,
  onEdit,
}: CanvasMemoProps) {
  const x = note.x ?? 0
  const y = note.y ?? 0
  const backgroundColor = note.backgroundColor ?? defaultMemoBackgroundColor
  const palette = deriveSurfaceContrastPalette(backgroundColor)
  const textBox = memoTextRect({ x: 0, y: 0, width: note.width, height: note.height })
  const showHint = selected && (body === "")
  const displayText = showHint ? "메모 입력" : body
  const fontSize = note.fontSize ?? defaultMemoFontSize
  const hasVisibleTextBox = (textBox.width > 0) && (textBox.height > 0)
  const hasText = (displayText.length > 0) && hasVisibleTextBox
  const showText = (!editing) && hasText

  return (
    <Group x={x} y={y} name="memo" id={note.id}>
      <Rect
        x={0}
        y={0}
        width={note.width}
        height={note.height}
        fill={backgroundColor}
        stroke={palette.scrollThumbRest}
        strokeWidth={1}
        strokeScaleEnabled={false}
        onDblClick={onEdit ? () => onEdit(note.id) : undefined}
      />
      {showText && (
        <MemoText
          rect={textBox}
          body={displayText}
          hint={showHint}
          fill={palette.foreground}
          syntaxMarker={palette.syntaxMarker}
          codeSurface={palette.codeSurface}
          fontSize={fontSize}
          typography={paint.memo}
        />
      )}
    </Group>
  )
}, sameCanvasMemo)
