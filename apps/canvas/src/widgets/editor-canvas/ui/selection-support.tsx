import { Line } from "react-konva"

import type { Rect } from "@/entities/project"

import { selectionContrast } from "../model/selection-contrast"
import { useSelectionSample } from "../model/use-selection-sample"

type SelectionSupportProps = {
  image?: HTMLImageElement
  original: Blob
  crop?: Rect
  frame: Rect
  outline: Rect
  accent: string
  background: string
  opacity: number
  strokeWidth: number
}

export function SelectionSupport({
  image, original, crop, frame, outline, accent, background, opacity, strokeWidth,
}: SelectionSupportProps) {
  const pixels = useSelectionSample(image, original, crop)
  if (!pixels) return null
  const segments = selectionContrast(pixels, frame, outline, { accent, background }, opacity)
  return segments.map(({ id, points, color }) => <Line key={id} points={points} stroke={color}
    strokeWidth={strokeWidth} strokeScaleEnabled={false} listening={false} />)
}
