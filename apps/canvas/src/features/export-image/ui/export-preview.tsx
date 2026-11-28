import { Maximize, ZoomIn, ZoomOut } from "lucide-react"
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { Button } from "react-aria-components/Button"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import { PercentSlider, IconButton } from "@/shared/ui"

import { defaultPreviewZoom as fitZoom } from "../model/export-selection-state"
import "./export-preview.css"

const maximumZoom = 400
const zoomStep = 25
const panStep = 32
const direction = {
  ArrowLeft: [-panStep, 0],
  ArrowRight: [panStep, 0],
  ArrowUp: [0, -panStep],
  ArrowDown: [0, panStep],
} as const

type Drag = { id: number; x: number; y: number; left: number; top: number; captured: boolean }

type ExportPreviewProps = {
  url?: string
  loading: boolean
  aspectRatio: number
  contentKey: string
  zoomControl?: { value: number; onChange: (value: number) => void }
  onOpenRange?: () => void
  children?: ReactNode
}

export function ExportPreview({ url, loading, aspectRatio, contentKey, zoomControl, onOpenRange, children }: ExportPreviewProps) {
  const [scale, setScale] = useState({ contentKey, zoom: fitZoom })
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag>(null)
  const suppressPointerActivation = useRef(false)
  const contentChanged = scale.contentKey !== contentKey
  if (!zoomControl && contentChanged) setScale({ contentKey, zoom: fitZoom })
  const zoom = zoomControl?.value ?? (contentChanged ? fitZoom : scale.zoom)

  useLayoutEffect(() => {
    drag.current = null
    viewport.current?.scrollTo(0, 0)
  }, [contentKey])

  function setZoom(zoom: number) {
    if (zoomControl) {
      zoomControl.onChange(zoom)
      return
    }
    setScale({ contentKey, zoom })
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return
    suppressPointerActivation.current = false
    if (zoom === fitZoom) return
    if (event.target instanceof Element && event.target.closest("[data-export-selection-control]")) return
    const target = event.currentTarget
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: target.scrollLeft, top: target.scrollTop, captured: false }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    let origin = drag.current
    if (origin?.id !== event.pointerId) return
    if (!origin.captured) {
      const distanceX = event.clientX - origin.x
      const distanceY = event.clientY - origin.y
      if (Math.hypot(distanceX, distanceY) < 3) return
      event.currentTarget.setPointerCapture(event.pointerId)
      origin = { ...origin, captured: true }
      drag.current = origin
      suppressPointerActivation.current = true
    }
    event.currentTarget.scrollTo(origin.left + origin.x - event.clientX, origin.top + origin.y - event.clientY)
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  function pan(event: KeyboardEvent<HTMLDivElement>) {
    if (!(event.key in direction)) return
    const [left, top] = direction[event.key as keyof typeof direction]
    event.preventDefault()
    event.currentTarget.scrollBy(left, top)
  }

  function fit() {
    setZoom(fitZoom)
    viewport.current?.scrollTo(0, 0)
  }

  return <div className="export-preview" hidden={!loading && !url}>
    <div className="export-preview-frame">
      <div ref={viewport} className="export-preview-viewport" role="region" aria-label="내보내기 미리보기 이동"
        tabIndex={0} data-zoomed={zoom > fitZoom} onKeyDown={pan} onPointerDownCapture={start}
        onPointerMoveCapture={move} onPointerUpCapture={end} onPointerCancelCapture={end}
        onLostPointerCaptureCapture={end}>
        <div className="export-preview-inset">
          <div className="export-preview-image"
            style={{ "--preview-scale": zoom / fitZoom, "--preview-aspect": aspectRatio } as CSSProperties}>
            {url && (onOpenRange ? <Button className="export-preview-open" aria-label="내보내기 범위 편집" onPress={(event) => {
              if (event.pointerType !== "keyboard" && event.pointerType !== "virtual" && suppressPointerActivation.current) return
              onOpenRange()
            }}>
              <img src={url} alt="내보내기 미리보기" draggable={false} />
            </Button> : <img src={url} alt="내보내기 미리보기" draggable={false} />)}
            {url && children}
          </div>
        </div>
      </div>
      {loading && <div className="export-preview-loading" role="status">미리보기를 생성하는 중입니다.</div>}
    </div>
    <div className="export-preview-tools">
      <IconButton type="button" className="export-preview-zoom" aria-label="미리보기 축소"
        isDisabled={zoom === fitZoom} onPress={() => setZoom(Math.max(fitZoom, zoom - zoomStep))}>
        <ZoomOut aria-hidden="true" />
      </IconButton>
      <PercentSlider label="미리보기 배율" hideLabel hideValue minValue={fitZoom} maxValue={maximumZoom} step={zoomStep}
        value={zoom} onChange={setZoom} />
      <IconButton type="button" className="export-preview-zoom" aria-label="미리보기 확대"
        isDisabled={zoom === maximumZoom} onPress={() => setZoom(Math.min(maximumZoom, zoom + zoomStep))}>
        <ZoomIn aria-hidden="true" />
      </IconButton>
      <output aria-label="현재 미리보기 배율">{zoom}%</output>
      <TooltipTrigger>
        <IconButton type="button" className="export-preview-zoom" aria-label="미리보기 맞춤" onPress={fit}>
          <Maximize aria-hidden="true" />
        </IconButton>
        <Tooltip className="control-tooltip">미리보기 맞춤</Tooltip>
      </TooltipTrigger>
    </div>
  </div>
}
