import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"

import type { Rect, Size } from "@/entities/project"
import { sameRect } from "../model/export-selection-state"
import { resizeSelection, type Handle } from "../model/resize-selection"

const handles = [
  ["왼쪽 위", -1, -1], ["위", 0, -1], ["오른쪽 위", 1, -1],
  ["왼쪽", -1, 0], ["오른쪽", 1, 0],
  ["왼쪽 아래", -1, 1], ["아래", 0, 1], ["오른쪽 아래", 1, 1],
] as const
const edges = [
  { side: "top", direction: [0, -1], from: ["left", "top"], to: ["right", "top"] },
  { side: "right", direction: [1, 0], from: ["right", "top"], to: ["right", "bottom"] },
  { side: "bottom", direction: [0, 1], from: ["left", "bottom"], to: ["right", "bottom"] },
  { side: "left", direction: [-1, 0], from: ["left", "top"], to: ["left", "bottom"] },
] as const
const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const

type PreviewSelectionProps = { source: Rect; region: Rect; onChange: (rect: Rect) => void }
type Drag = { id: number; x: number; y: number; handle: Handle; region: Rect; scaleX: number; scaleY: number }

function percent(value: number, size: number) {
  return `${100 * value / size}%`
}

export function PreviewSelection({ source, region, onChange }: PreviewSelectionProps) {
  const surface = useRef<HTMLDivElement>(null)
  const size = useRef<Size>(null)
  const drag = useRef<Drag>(null)
  const [draft, setDraft] = useState<Rect>()
  const rect = draft ?? region
  const left = rect.x - source.x
  const top = rect.y - source.y

  useLayoutEffect(() => {
    const element = surface.current
    if (!element) return

    const resize = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      size.current = { width, height }
    })
    resize.observe(element)
    return () => {
      resize.disconnect()
      size.current = null
    }
  }, [])

  function start(event: PointerEvent<Element>, handle: Handle) {
    if (!event.isPrimary || event.button !== 0) return
    const measured = size.current
    if (!measured?.width || !measured.height) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, handle, region,
      scaleX: source.width / measured.width,
      scaleY: source.height / measured.height,
    }
  }

  function draggedRect(event: PointerEvent<Element>) {
    const origin = drag.current
    if (origin?.id !== event.pointerId) return
    const dx = Math.round((event.clientX - origin.x) * origin.scaleX)
    const dy = Math.round((event.clientY - origin.y) * origin.scaleY)
    return resizeSelection(origin.region, source, origin.handle, dx, dy)
  }

  function move(event: PointerEvent<Element>) {
    const next = draggedRect(event)
    if (next) setDraft((previous) => sameRect(previous ?? region, next) ? previous : next)
  }

  function finish(event: PointerEvent<Element>, commit: boolean) {
    if (drag.current?.id !== event.pointerId) return
    const next = commit ? draggedRect(event) : undefined
    drag.current = null
    setDraft(undefined)
    if (next) apply(next)
  }

  function apply(next: Rect) {
    if (sameRect(next, region)) return
    onChange(next)
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, [horizontal, vertical]: Handle) {
    if (!(event.key in arrows)) return
    const [dx, dy] = arrows[event.key as keyof typeof arrows]
    const step = event.shiftKey ? 10 : 1
    apply(resizeSelection(region, source, [horizontal, vertical], dx * step, dy * step))
  }

  const coordinates = {
    left: percent(left, source.width),
    top: percent(top, source.height),
    right: percent(left + rect.width, source.width),
    bottom: percent(top + rect.height, source.height),
  }
  const widthPercent = percent(rect.width, source.width)
  const heightPercent = percent(rect.height, source.height)
  return (
    <div ref={surface} className="export-preview-selection" role="group" aria-label="내보내기 범위 조절">
      <div className="export-selection-shade" aria-hidden="true"
        style={{ left: coordinates.left, top: coordinates.top, width: widthPercent, height: heightPercent }} />
      <svg className="export-selection-hit-area" aria-hidden="true">
        {edges.map(({ side, direction, from: [x1, y1], to: [x2, y2] }) => (
          <line key={side} className="export-selection-edge" data-export-selection-control
            x1={coordinates[x1]} y1={coordinates[y1]} x2={coordinates[x2]} y2={coordinates[y2]}
            onPointerDown={(event) => start(event, direction)}
            onPointerMove={move}
            onPointerUp={(event) => finish(event, true)}
            onPointerCancel={(event) => finish(event, false)}
            onLostPointerCapture={(event) => finish(event, false)} />
        ))}
      </svg>
      {handles.map(([label, horizontal, vertical]) => (
        <button key={label} type="button" className="export-selection-handle" data-export-selection-control
          aria-label={`내보내기 범위 ${label} 조절`}
          style={{
            left: percent(left + rect.width * ((horizontal + 1) / 2), source.width),
            top: percent(top + rect.height * ((vertical + 1) / 2), source.height),
          }}
          onPointerDown={(event) => start(event, [horizontal, vertical])}
          onPointerMove={move}
          onPointerUp={(event) => finish(event, true)}
          onPointerCancel={(event) => finish(event, false)}
          onLostPointerCapture={(event) => finish(event, false)}
          onKeyDown={(event) => onKeyDown(event, [horizontal, vertical])} />
      ))}
    </div>
  )
}
