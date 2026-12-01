import { Hand, Maximize, Minus, MousePointer2, Plus } from "lucide-react"
import { memo, type ReactNode } from "react"
import { ToggleButton } from "react-aria-components/ToggleButton"
import { ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"

import { IconButton } from "@/shared/ui"

type CanvasModeProps = {
  hand: boolean
  onChange: (hand: boolean) => void
}

export const CanvasMode = memo(function CanvasMode({ hand, onChange }: CanvasModeProps) {
  return (
    <ToggleButtonGroup className="editor-mode" aria-label="캔버스 조작 도구" selectionMode="single" disallowEmptySelection
      selectedKeys={hand ? ["hand"] : ["select"]} onSelectionChange={(keys) => onChange(keys.has("hand"))}>
      <ToggleButton id="select" aria-label="선택">
        <MousePointer2 aria-hidden="true" />
        <span className="editor-tool-label">선택</span>
      </ToggleButton>
      <ToggleButton id="hand" aria-label="화면 이동">
        <Hand aria-hidden="true" />
        <span className="editor-tool-label">화면 이동</span>
      </ToggleButton>
    </ToggleButtonGroup>
  )
})

type CanvasZoomProps = {
  scale: number
  onZoom: (inward: boolean) => void
  children: ReactNode
}

function zoomLabel(scale: number) {
  const percentage = scale * 100
  if (percentage < 0.1) return "<0.1%"
  if (percentage < 10) return `${percentage.toFixed(1)}%`
  return `${Math.round(percentage)}%`
}

export function CanvasZoom({ scale, onZoom, children }: CanvasZoomProps) {
  return (
    <div className="editor-zoom" role="group" aria-label="캔버스 확대 및 축소">
      <IconButton type="button" aria-label="축소" onPress={() => onZoom(false)}><Minus aria-hidden="true" /></IconButton>
      <output aria-label="확대율">{zoomLabel(scale)}</output>
      <IconButton type="button" aria-label="확대" onPress={() => onZoom(true)}><Plus aria-hidden="true" /></IconButton>
      {children}
    </div>
  )
}

type CanvasFitProps = { onPress: () => void }

export const CanvasFit = memo(function CanvasFit({ onPress }: CanvasFitProps) {
  return (
    <TooltipTrigger>
      <IconButton type="button" aria-label="전체 보기" onPress={onPress}>
        <Maximize aria-hidden="true" />
      </IconButton>
      <Tooltip className="control-tooltip">전체 보기</Tooltip>
    </TooltipTrigger>
  )
})
