import { Crop, LoaderCircle, RotateCcw } from "lucide-react"
import { memo, use, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { Button } from "react-aria-components/Button"
import { PercentSlider, IconButton, Tooltip, useMobileSheetExpanded } from "@/shared/ui"

import { defaultPreviewZoom as fitZoom } from "../model/export-selection-state"
import { maximumPreviewZoom, minimumPreviewZoom } from "../model/preview-view"
import type { ExportFormat } from "../model/request"
import { usePreviewFocus } from "./use-preview-focus"
import { usePreviewGestures } from "./use-preview-gestures"
import { maximumRangePreviewZoom, useRangePreview } from "./use-range-preview"
import { PreviewSession } from "./preview-session"
import { PreviewFeedback } from "./preview-feedback"
import "./export-preview.css"

const keyboardZoomStep = 25
const keyboardZoomIn = 1.15
const keyboardZoomOut = 0.85
const sliderStep = 5
const panStep = 32
const previewLabel = "내보내기 미리보기 이동"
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

type PreviewZoomProps = {
  value: number
  maximum: number
  disabled: boolean
  onChange: (value: number) => void
}

const PreviewZoom = memo(function PreviewZoom({ value, maximum, disabled, onChange }: PreviewZoomProps) {
  return (
    <PercentSlider label="미리보기 배율" hideValue minValue={minimumPreviewZoom} maxValue={maximum} isDisabled={disabled}
      step={sliderStep} value={value} onChange={onChange}>
      <output aria-label="현재 미리보기 배율">{value}%</output>
    </PercentSlider>
  )
})

export function ExportPreview({ url, loading, retry, format, aspectRatio, onOpenRange, onResetRange, rangeEditor, mobile, children }: ExportPreviewProps) {
  const sheetExpanded = useMobileSheetExpanded()
  const session = use(PreviewSession)
  if (!session) throw new Error("Export preview requires an active session")
  const zoomEnabled = !mobile || sheetExpanded
  const { contentKey, zoom: sessionZoom, setZoom: setSessionZoom, position, focus } = session
  const { bindPreview, resetButton } = usePreviewFocus(rangeEditor ? undefined : focus)
  const viewport = useRef<HTMLDivElement>(null)
  const mobileNavigation = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLDivElement>(null)
  const rangeTrigger = useRef<HTMLButtonElement>(null)
  const drag = useRef<Drag>(null)
  const suppressPointerActivation = useRef(false)
  const range = useRangePreview({ viewport, contentKey, enabled: rangeEditor })
  const zoom = rangeEditor ? range.zoom : sessionZoom
  const showInlineReset = !mobile && !rangeEditor
  const visibleZoom = Math.round(zoom)
  const maximumZoom = rangeEditor ? maximumRangePreviewZoom : maximumPreviewZoom
  const gestures = usePreviewGestures({
    contentKey, zoom, onZoom: setSessionZoom, viewport, image,
    position: rangeEditor ? undefined : position,
    wheelZoom: showInlineReset,
    enabled: zoomEnabled,
  })
  const setZoom = rangeEditor ? range.setZoom : gestures.zoomTo

  useLayoutEffect(() => {
    drag.current = null
    suppressPointerActivation.current = false
  }, [contentKey])

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return
    suppressPointerActivation.current = false
    if (!rangeEditor && zoom === fitZoom && !onOpenRange) return
    if (range.trackSelectionPointer(event.target, event.pointerId)) return
    const offset = rangeEditor ? range.offset : gestures.getPosition()
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      left: offset.x, top: offset.y,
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
      if (!rangeEditor && zoom <= fitZoom) return
      event.currentTarget.setPointerCapture(event.pointerId)
      origin = { ...origin, captured: true }
      drag.current = origin
    }
    const dx = event.clientX - origin.x
    const dy = event.clientY - origin.y
    if (rangeEditor) range.moveTo(origin.left + dx, origin.top + dy)
    else gestures.moveTo(origin.left + dx, origin.top + dy)
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  function pan(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    if (!zoomEnabled) return
    if (["+", "=", "-"].includes(event.key)) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const zoomOut = event.key === "-"
      if (mobile) {
        const change = zoomOut ? -keyboardZoomStep : keyboardZoomStep
        setZoom(zoom + change)
      } else {
        const factor = zoomOut ? keyboardZoomOut : keyboardZoomIn
        if (rangeEditor) range.setZoom(zoom * factor)
        else gestures.zoomBy(factor)
      }
      return
    }
    if (!(event.key in direction)) return
    const [left, top] = direction[event.key as keyof typeof direction]
    if (rangeEditor) range.translate(-left, -top)
    else if (mobile || zoom > fitZoom) gestures.translate(-left, -top)
  }

  function fit() {
    if (!zoomEnabled) return
    gestures.reset()
  }

  function openRange() {
    rangeTrigger.current?.focus({ preventScroll: true })
    onOpenRange?.()
  }

  const hasImage = Boolean(url)
  const initialLoading = loading && !hasImage
  const updatingPreview = loading && hasImage
  const showUpdating = updatingPreview && !retry

  return <div ref={bindPreview} className="export-preview">
    <div ref={mobileNavigation} className="export-preview-navigation" role={mobile ? "region" : undefined}
      aria-label={mobile ? previewLabel : undefined}
      tabIndex={mobile && zoomEnabled ? 0 : undefined} onKeyDown={mobile && zoomEnabled ? pan : undefined}>
      <div className="export-preview-frame">
        <div ref={viewport} className="export-preview-viewport" role={mobile ? undefined : "region"}
          aria-label={mobile ? undefined : previewLabel} tabIndex={mobile ? undefined : 0} data-format={format} data-zoomed={zoom > fitZoom} data-range-click={Boolean(onOpenRange)} data-mobile={mobile}
          onClick={onOpenRange ? () => { if (!suppressPointerActivation.current) openRange() } : undefined}
          onKeyDown={mobile ? undefined : pan} onPointerDownCapture={mobile ? gestures.start : start}
          onPointerMoveCapture={mobile ? gestures.move : move} onPointerUpCapture={mobile ? gestures.finish : end}
          onPointerCancelCapture={mobile ? gestures.finish : end} onLostPointerCaptureCapture={mobile ? gestures.finish : end}>
          <div className="export-preview-inset">
            <div ref={image} className="export-preview-image"
              style={{
                "--preview-scale": zoom / fitZoom,
                "--preview-aspect": aspectRatio,
                "--preview-x": rangeEditor ? `${range.offset.x}px` : undefined,
                "--preview-y": rangeEditor ? `${range.offset.y}px` : undefined,
              } as CSSProperties}>
              {url && <img src={url} alt="내보내기 미리보기" draggable={false} />}
              {url && children}
            </div>
          </div>
        </div>
        <PreviewFeedback loading={initialLoading} onRetry={retry && (() => {
          const navigation = mobile ? mobileNavigation.current : viewport.current
          navigation?.focus({ preventScroll: true })
          retry()
        })} />
        {showUpdating && (
          <div className="export-preview-updating" role="status" aria-label="미리보기를 갱신하는 중입니다.">
            <LoaderCircle className="status-progress" aria-hidden="true" />
          </div>
        )}
        {(onOpenRange || rangeEditor || mobile) && <div className="export-preview-actions">
          {!rangeEditor && onResetRange && <Button className="export-preview-open" type="button" onPress={onResetRange}>
            출력 범위 초기화
          </Button>}
          {rangeEditor && onResetRange && (
            <Tooltip label="범위 재설정" placement="bottom">
              <IconButton className="export-preview-open export-preview-icon"
                aria-label="범위 재설정" onPress={onResetRange}>
                <RotateCcw aria-hidden="true" />
              </IconButton>
            </Tooltip>
          )}
          {onOpenRange && (
            <Tooltip label="출력 범위 조절" placement="bottom">
              <IconButton ref={rangeTrigger} className="export-preview-open export-preview-icon"
                aria-label="출력 범위 조절" onPress={openRange}>
                <Crop aria-hidden="true" />
              </IconButton>
            </Tooltip>
          )}
          {mobile && (
            <Tooltip label="미리보기 초기화" placement="bottom" isDisabled={!zoomEnabled}>
              <IconButton ref={resetButton} className="export-preview-open export-preview-icon"
                aria-label="미리보기 초기화" isDisabled={!zoomEnabled} onPress={fit}>
                <RotateCcw aria-hidden="true" />
              </IconButton>
            </Tooltip>
          )}
        </div>}
      </div>
    </div>
    <div className="export-preview-tools">
      <PreviewZoom value={visibleZoom} maximum={maximumZoom} disabled={!zoomEnabled} onChange={setZoom} />
      {showInlineReset && (
        <Tooltip label="미리보기 배율 초기화" placement="bottom" isDisabled={!zoomEnabled}>
          <IconButton ref={resetButton} type="button" className="export-preview-zoom" aria-label="미리보기 배율 초기화" onPress={fit}>
            <RotateCcw aria-hidden="true" />
          </IconButton>
        </Tooltip>
      )}
    </div>
  </div>
}
