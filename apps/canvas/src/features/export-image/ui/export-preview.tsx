import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react"
import { Button } from "react-aria-components/Button"
import { Label } from "react-aria-components/Label"
import { Slider, SliderThumb, SliderTrack } from "react-aria-components/Slider"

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

export function ExportPreview({ url }: { url: string }) {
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

  return <div className="export-preview">
    <div ref={viewport} className="export-preview-viewport" role="region" aria-label="내보내기 미리보기 이동"
      tabIndex={0} data-zoomed={zoom > fitZoom} onKeyDown={pan} onPointerDown={start}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <img src={url} alt="내보내기 미리보기" draggable={false}
        style={{ "--preview-scale": zoom / fitZoom } as CSSProperties} />
    </div>
    <Slider className="quality-slider" minValue={fitZoom} maxValue={maximumZoom} step={zoomStep}
      value={zoom} onChange={setZoom}>
      <Label>미리보기 배율</Label>
      <span aria-hidden="true">{zoom}%</span>
      <SliderTrack className="quality-track"><SliderThumb className="quality-thumb" /></SliderTrack>
    </Slider>
    <Button type="button" className="control-button" onPress={fit}>전체 보기</Button>
  </div>
}
