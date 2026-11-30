import { useLayoutEffect, useRef, useState, type PointerEvent } from "react"

type Point = { x: number; y: number }

type PreviewGestures = {
  contentKey: string
  zoom: number
  onZoom: (zoom: number) => void
}

const origin = { x: 0, y: 0 }
const minimumPinchDistance = 1
const maximumContacts = 2
export const minimumPreviewZoom = 50
export const maximumPreviewZoom = 400

export function clampPreviewZoom(zoom: number) {
  return Math.min(maximumPreviewZoom, Math.max(minimumPreviewZoom, zoom))
}

function midpoint(first: Point, second: Point): Point {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
}

function distance(first: Point, second: Point) {
  return Math.hypot(first.x - second.x, first.y - second.y)
}

export function usePreviewGestures({ contentKey, zoom, onZoom }: PreviewGestures) {
  const contacts = useRef(new Map<number, Point>())
  const pinchZoom = useRef(zoom)
  const [position, setPosition] = useState({ contentKey, offset: origin })
  if (position.contentKey !== contentKey) setPosition({ contentKey, offset: origin })
  const offset = position.contentKey === contentKey ? position.offset : origin

  useLayoutEffect(() => {
    const active = contacts.current
    return () => active.clear()
  }, [contentKey])

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || contacts.current.size >= maximumContacts) return
    contacts.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (contacts.current.size === maximumContacts) pinchZoom.current = zoom
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function translate(x: number, y: number) {
    setPosition((previous) => {
      const offset = previous.contentKey === contentKey ? previous.offset : origin
      return { contentKey, offset: { x: offset.x + x, y: offset.y + y } }
    })
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = contacts.current
    const previous = active.get(event.pointerId)
    if (!previous) return

    const next = { x: event.clientX, y: event.clientY }
    active.set(event.pointerId, next)
    const other = [...active].find(([id]) => id !== event.pointerId)?.[1]
    if (!other) {
      translate(next.x - previous.x, next.y - previous.y)
      return
    }

    const start = midpoint(previous, other)
    const end = midpoint(next, other)
    const startDistance = Math.max(minimumPinchDistance, distance(previous, other))
    const currentZoom = pinchZoom.current
    const nextZoom = clampPreviewZoom(currentZoom * (distance(next, other) / startDistance))
    const factor = nextZoom / currentZoom
    pinchZoom.current = nextZoom
    const bounds = event.currentTarget.getBoundingClientRect()
    const centerX = bounds.x + bounds.width / 2
    const centerY = bounds.y + bounds.height / 2
    setPosition((previous) => {
      const offset = previous.contentKey === contentKey ? previous.offset : origin
      return {
        contentKey,
        offset: {
          x: end.x - centerX - factor * (start.x - centerX - offset.x),
          y: end.y - centerY - factor * (start.y - centerY - offset.y),
        },
      }
    })
    onZoom(nextZoom)
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    contacts.current.delete(event.pointerId)
  }

  function reset() {
    setPosition({ contentKey, offset: origin })
  }

  return { offset, start, move, finish, translate, reset }
}
