import { Hand, Maximize, Minus, MousePointer2, Plus } from "lucide-react"
import { ToggleButton } from "react-aria-components/ToggleButton"
import { ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"

import { IconButton, PercentSlider } from "@/shared/ui"

import { maximumZoom, minimumZoom } from "../model/viewport"

type CanvasModeProps = {
  hand: boolean
  onChange: (hand: boolean) => void
}

export function CanvasMode({ hand, onChange }: CanvasModeProps) {
  return (
    <ToggleButtonGroup className="editor-mode" aria-label="캔버스 조작 도구" selectionMode="single" disallowEmptySelection
      selectedKeys={hand ? ["hand"] : ["select"]} onSelectionChange={(keys) => onChange(keys.has("hand"))}>
      <ToggleButton id="select" aria-label="선택">
        <MousePointer2 aria-hidden="true" />
      </ToggleButton>
      <ToggleButton id="hand" aria-label="화면 이동">
        <Hand aria-hidden="true" />
      </ToggleButton>
    </ToggleButtonGroup>
  )
}

type CanvasScaleProps = {
  scale: number
  onChange: (scale: number) => void
}

export function CanvasScale({ scale, onChange }: CanvasScaleProps) {
  const minimum = minimumZoom * 100
  const maximum = maximumZoom * 100
  const percentage = Math.round(scale * 100)
  const value = Math.max(minimum, Math.min(maximum, percentage))

  return (
    <PercentSlider label="캔버스 배율" hideValue minValue={minimum} maxValue={maximum} step={1}
      value={value} onChange={(next) => onChange(next / 100)} />
  )
}

type CanvasZoomProps = {
  scale: number
  onZoom: (inward: boolean) => void
  onFit: () => void
}

function zoomLabel(scale: number) {
  const percentage = scale * 100
  if (percentage < 0.1) return "<0.1%"
  if (percentage < 10) return `${percentage.toFixed(1)}%`
  return `${Math.round(percentage)}%`
}

export function CanvasZoom({ scale, onZoom, onFit }: CanvasZoomProps) {
  return (
    <div className="editor-zoom" role="group" aria-label="캔버스 확대 및 축소">
      <IconButton type="button" aria-label="축소" onPress={() => onZoom(false)}><Minus aria-hidden="true" /></IconButton>
      <output aria-label="확대율">{zoomLabel(scale)}</output>
      <IconButton type="button" aria-label="확대" onPress={() => onZoom(true)}><Plus aria-hidden="true" /></IconButton>
      <TooltipTrigger>
        <IconButton type="button" aria-label="전체 보기" onPress={onFit}>
          <Maximize aria-hidden="true" />
        </IconButton>
        <Tooltip className="control-tooltip">전체 보기</Tooltip>
      </TooltipTrigger>
    </div>
  )
}
