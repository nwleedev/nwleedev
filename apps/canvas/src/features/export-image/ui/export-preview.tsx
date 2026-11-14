import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react"
import { Button } from "react-aria-components/Button"
import { PercentSlider } from "@/shared/ui"

import "./export-preview.css"

const fitZoom = 100
const maximumZoom = 400
const zoomStep = 25
const panStep = 32
const direction = {
  ArrowLeft: [-panStep, 0],
  ArrowRight: [panStep, 0],
  ArrowUp: [0, -panStep],
  ArrowDown: [0, panStep],
} as const

type Drag = { id: number; x: number; y: number; left: number; top: number }

export function ExportPreview({ url, loading, aspectRatio }: { url?: string; loading: boolean; aspectRatio: number }) {
  const [zoom, setZoom] = useState(fitZoom)
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag>(null)

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || zoom === fitZoom) return
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: target.scrollLeft, top: target.scrollTop }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const origin = drag.current
    if (origin?.id !== event.pointerId) return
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
        tabIndex={0} data-zoomed={zoom > fitZoom} onKeyDown={pan} onPointerDown={start}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
        <div className="export-preview-image"
          style={{ "--preview-scale": zoom / fitZoom, "--preview-aspect": aspectRatio } as CSSProperties}>
          {url && <img src={url} alt="내보내기 미리보기" draggable={false} />}
        </div>
      </div>
      {loading && <div className="export-preview-loading" role="status">미리보기를 만드는 중입니다.</div>}
    </div>
    <div className="export-preview-tools">
      <Button type="button" className="export-preview-zoom" aria-label="미리보기 축소"
        isDisabled={zoom === fitZoom} onPress={() => setZoom(Math.max(fitZoom, zoom - zoomStep))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5M7 10h6" /></svg>
      </Button>
      <PercentSlider label="미리보기 배율" hideLabel hideValue minValue={fitZoom} maxValue={maximumZoom} step={zoomStep}
        value={zoom} onChange={setZoom} />
      <Button type="button" className="export-preview-zoom" aria-label="미리보기 확대"
        isDisabled={zoom === maximumZoom} onPress={() => setZoom(Math.min(maximumZoom, zoom + zoomStep))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5M7 10h6m-3-3v6" /></svg>
      </Button>
      <output aria-label="현재 미리보기 배율">{zoom}%</output>
      <Button type="button" className="control-button" onPress={fit}>전체 보기</Button>
    </div>
  </div>
}
