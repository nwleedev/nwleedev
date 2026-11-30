import { CircleAlert, Crop, LoaderCircle, RotateCcw } from "lucide-react"
import { use, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { Button } from "react-aria-components/Button"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import { PercentSlider, IconButton } from "@/shared/ui"

import { defaultPreviewZoom as fitZoom } from "../model/export-selection-state"
import type { ExportFormat } from "../model/request"
import { clampPreviewZoom, maximumPreviewZoom, minimumPreviewZoom, usePreviewGestures } from "./use-preview-gestures"
import { maximumRangePreviewZoom, useRangePreview } from "./use-range-preview"
import { PreviewSession } from "./preview-session"
import "./export-preview.css"

const zoomStep = 25
const rangeZoomStep = 5
const touchSliderStep = 1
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
  retry?: () => void
  format: ExportFormat
  aspectRatio: number
  onOpenRange?: () => void
  onResetRange?: () => void
  rangeEditor?: boolean
  mobile?: boolean
  children?: ReactNode
}

export function ExportPreview({ url, loading, retry, format, aspectRatio, onOpenRange, onResetRange, rangeEditor, mobile, children }: ExportPreviewProps) {
  const session = use(PreviewSession)
  if (!session) throw new Error("Export preview requires an active session")
  const { contentKey, zoom: sessionZoom, setZoom: setSessionZoom } = session
  const viewport = useRef<HTMLDivElement>(null)
  const rangeTrigger = useRef<HTMLButtonElement>(null)
  const drag = useRef<Drag>(null)
  const suppressPointerActivation = useRef(false)
  const range = useRangePreview({ viewport, contentKey, enabled: rangeEditor })
  const zoom = rangeEditor ? range.zoom : sessionZoom
  const showInlineReset = !mobile && !rangeEditor
  const visibleZoom = Math.round(zoom)
  const maximumZoom = rangeEditor ? maximumRangePreviewZoom : maximumPreviewZoom
  const sliderStep = mobile ? touchSliderStep : (rangeEditor ? rangeZoomStep : zoomStep)
  const gestures = usePreviewGestures({ contentKey, zoom, onZoom: setZoom })
  const offset = rangeEditor ? range.offset : (mobile ? gestures.offset : undefined)

  useLayoutEffect(() => {
    drag.current = null
    suppressPointerActivation.current = false
    viewport.current?.scrollTo(0, 0)
  }, [contentKey])

  function setZoom(zoom: number) {
    if (!rangeEditor) {
      setSessionZoom(zoom)
      return
    }
    range.setZoom(zoom)
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return
    suppressPointerActivation.current = false
    if (!rangeEditor && zoom === fitZoom && !onOpenRange) return
    if (event.target instanceof Element && event.target.closest("[data-export-selection-control]")) return
    const target = event.currentTarget
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      left: rangeEditor ? range.offset.x : target.scrollLeft,
      top: rangeEditor ? range.offset.y : target.scrollTop,
      captured: false,
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    let origin = drag.current
    if (origin?.id !== event.pointerId) return
    if (!origin.captured) {
      const distanceX = event.clientX - origin.x
      const distanceY = event.clientY - origin.y
      if (Math.hypot(distanceX, distanceY) < 3) return
      suppressPointerActivation.current = true
      if (!rangeEditor && zoom === fitZoom) return
      event.currentTarget.setPointerCapture(event.pointerId)
      origin = { ...origin, captured: true }
      drag.current = origin
    }
    const dx = event.clientX - origin.x
    const dy = event.clientY - origin.y
    if (rangeEditor) range.moveTo(origin.left + dx, origin.top + dy)
    else event.currentTarget.scrollTo(origin.left - dx, origin.top - dy)
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  function pan(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    if (mobile && ["+", "=", "-"].includes(event.key)) {
      const change = event.key === "-" ? -zoomStep : zoomStep
      setZoom(clampPreviewZoom(zoom + change))
      return
    }
    if (!(event.key in direction)) return
    const [left, top] = direction[event.key as keyof typeof direction]
    if (rangeEditor) range.translate(-left, -top)
    else if (mobile) gestures.translate(-left, -top)
    else event.currentTarget.scrollBy(left, top)
  }

  function fit() {
    if (rangeEditor) {
      range.reset()
      return
    }
    setZoom(fitZoom)
    if (mobile) gestures.reset()
    viewport.current?.scrollTo(0, 0)
  }

  function openRange() {
    rangeTrigger.current?.focus({ preventScroll: true })
    onOpenRange?.()
  }

  return <div className="export-preview">
    <div className="export-preview-frame">
      <div ref={viewport} className="export-preview-viewport" role="region" aria-label="내보내기 미리보기 이동"
        tabIndex={0} data-format={format} data-zoomed={zoom > fitZoom} data-range-click={Boolean(onOpenRange)} data-mobile={mobile}
        onClick={onOpenRange ? () => { if (!suppressPointerActivation.current) openRange() } : undefined}
        onKeyDown={pan} onPointerDownCapture={mobile ? gestures.start : start}
        onPointerMoveCapture={mobile ? gestures.move : move} onPointerUpCapture={mobile ? gestures.finish : end}
        onPointerCancelCapture={mobile ? gestures.finish : end} onLostPointerCaptureCapture={mobile ? gestures.finish : end}>
        <div className="export-preview-inset">
          <div className="export-preview-image"
            style={{
              "--preview-scale": zoom / fitZoom,
              "--preview-aspect": aspectRatio,
              "--preview-x": offset ? `${offset.x}px` : undefined,
              "--preview-y": offset ? `${offset.y}px` : undefined,
            } as CSSProperties}>
            {url && <img src={url} alt="내보내기 미리보기" draggable={false} />}
            {url && children}
          </div>
        </div>
      </div>
      {loading && !url && <div className="export-preview-state" role="status" aria-label="미리보기를 생성하는 중입니다.">
        <LoaderCircle className="status-progress" aria-hidden="true" />
      </div>}
      {retry && <div className="export-preview-state">
        <p role="alert"><CircleAlert aria-hidden="true" />미리보기를 생성하지 못했습니다.</p>
        <Button className="export-preview-retry" type="button" onPress={() => {
          viewport.current?.focus({ preventScroll: true })
          retry()
        }}>다시 시도</Button>
      </div>}
      {(onOpenRange || rangeEditor || mobile) && <div className="export-preview-actions">
        {onResetRange && <Button className="export-preview-open" type="button" onPress={onResetRange}>
          출력 범위 초기화
        </Button>}
        {onOpenRange && <IconButton ref={rangeTrigger} className="export-preview-open export-preview-icon"
          aria-label="출력 범위 조절" onPress={openRange}>
          <Crop aria-hidden="true" />
        </IconButton>}
        {(rangeEditor || mobile) && <IconButton className="export-preview-open export-preview-icon" aria-label="미리보기 초기화" onPress={fit}>
          <RotateCcw aria-hidden="true" />
        </IconButton>}
      </div>}
    </div>
    <div className="export-preview-tools" data-inline-reset={showInlineReset}>
      <PercentSlider label="미리보기 배율" hideValue minValue={minimumPreviewZoom} maxValue={maximumZoom}
        step={sliderStep} value={visibleZoom} onChange={setZoom} />
      <output aria-label="현재 미리보기 배율">{visibleZoom}%</output>
      {showInlineReset && <TooltipTrigger>
        <IconButton type="button" className="export-preview-zoom" aria-label="미리보기 배율 초기화" onPress={fit}>
          <RotateCcw aria-hidden="true" />
        </IconButton>
        <Tooltip className="control-tooltip">미리보기 배율 초기화</Tooltip>
      </TooltipTrigger>}
    </div>
  </div>
}
