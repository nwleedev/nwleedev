import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react"

import type { Rect } from "@/entities/project"
import { resizeSelection, type Handle } from "../model/resize-selection"

const handles = [
  ["왼쪽 위", -1, -1], ["위", 0, -1], ["오른쪽 위", 1, -1],
  ["왼쪽", -1, 0], ["오른쪽", 1, 0],
  ["왼쪽 아래", -1, 1], ["아래", 0, 1], ["오른쪽 아래", 1, 1],
] as const
const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const

type PreviewSelectionProps = { source: Rect; region: Rect; onChange: (rect: Rect) => void }
type Drag = { id: number; x: number; y: number; handle: Handle; region: Rect; scaleX: number; scaleY: number }

function percent(value: number, size: number) {
  return `${100 * value / size}%`
}

export function PreviewSelection({ source, region, onChange }: PreviewSelectionProps) {
  const surface = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag>(null)
  const [draft, setDraft] = useState<Rect>()
  const rect = draft ?? region

  function start(event: PointerEvent<HTMLButtonElement>, handle: Handle) {
    if (!event.isPrimary || event.button !== 0 || !surface.current) return
    const bounds = surface.current.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, handle, region,
      scaleX: source.width / bounds.width, scaleY: source.height / bounds.height,
    }
  }

  function draggedRect(event: PointerEvent<HTMLButtonElement>) {
    const origin = drag.current
    if (origin?.id !== event.pointerId) return
    const dx = Math.round((event.clientX - origin.x) * origin.scaleX)
    const dy = Math.round((event.clientY - origin.y) * origin.scaleY)
    return resizeSelection(origin.region, source, origin.handle, dx, dy)
  }

  function finish(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    if (drag.current?.id !== event.pointerId) return
    const next = commit ? draggedRect(event) : undefined
    drag.current = null
    setDraft(undefined)
    if (next) apply(next)
  }

  function apply(next: Rect) {
    if (next.x === region.x && next.y === region.y && next.width === region.width && next.height === region.height) return
    onChange(next)
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, [horizontal, vertical]: Handle) {
    if (!(event.key in arrows)) return
    event.preventDefault()
    event.stopPropagation()
    const [dx, dy] = arrows[event.key as keyof typeof arrows]
    const step = event.shiftKey ? 10 : 1
    apply(resizeSelection(region, source, [horizontal, vertical], dx * step, dy * step))
  }

  const left = rect.x - source.x
  const top = rect.y - source.y
  const leftPercent = percent(left, source.width)
  const topPercent = percent(top, source.height)
  const rightPercent = percent(left + rect.width, source.width)
  const bottomPercent = percent(top + rect.height, source.height)
  return (
    <div ref={surface} className="export-preview-selection" role="group" aria-label="내보내기 범위 조절">
      <div className="export-selection-shade" style={{
        clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${leftPercent} ${topPercent}, ${rightPercent} ${topPercent}, ${rightPercent} ${bottomPercent}, ${leftPercent} ${bottomPercent}, ${leftPercent} ${topPercent})`,
      }} />
      <svg className="export-selection-outline" aria-hidden="true">
        <rect data-export-selection-control x={leftPercent} y={topPercent}
          width={percent(rect.width, source.width)} height={percent(rect.height, source.height)} />
      </svg>
      {handles.map(([label, horizontal, vertical]) => (
        <button key={label} type="button" className="export-selection-handle" data-export-selection-control
          aria-label={`내보내기 범위 ${label} 조절`}
          style={{
            left: percent(left + rect.width * ((horizontal + 1) / 2), source.width),
            top: percent(top + rect.height * ((vertical + 1) / 2), source.height),
          }}
          onPointerDown={(event) => start(event, [horizontal, vertical])}
          onPointerMove={(event) => { const next = draggedRect(event); if (next) setDraft(next) }}
          onPointerUp={(event) => finish(event, true)}
          onPointerCancel={(event) => finish(event, false)}
          onLostPointerCapture={(event) => finish(event, false)}
          onKeyDown={(event) => onKeyDown(event, [horizontal, vertical])} />
      ))}
    </div>
  )
}
