import { useLayoutEffect, useRef, type PointerEvent, type RefObject } from "react"

import { trackBounds } from "@/shared/input"
import type { PreviewPosition } from "./preview-session"

type Point = { x: number; y: number }

type PreviewGestures = {
  contentKey: string
  zoom: number
  onZoom: (zoom: number) => void
  image: RefObject<HTMLDivElement | null>
  position?: RefObject<PreviewPosition | null>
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

type Pinch = ReturnType<typeof trackBounds> & { zoom: number }

function positionFor(contentKey: string, position: PreviewPosition | null | undefined): Point {
  return position?.contentKey === contentKey ? position : origin
}

function showPosition(image: HTMLDivElement | null, { x, y }: Point) {
  image?.style.setProperty("--preview-offset", `${x}px ${y}px`)
}

export function usePreviewGestures({ contentKey, zoom, onZoom, image, position }: PreviewGestures) {
  const contacts = useRef(new Map<number, Point>())
  const pinch = useRef<Pinch>(null)

  useLayoutEffect(() => {
    if (!position) return
    if (position.current?.contentKey !== contentKey) position.current = null
    showPosition(image.current, positionFor(contentKey, position.current))
    const active = contacts.current
    return () => {
      active.clear()
      pinch.current?.dispose()
      pinch.current = null
    }
  }, [contentKey, image, position])

  function getPosition() {
    return positionFor(contentKey, position?.current)
  }

  function moveTo(x: number, y: number) {
    if (!position) return
    const previous = getPosition()
    if (x === previous.x && y === previous.y) return
    const next = { contentKey, x, y }
    position.current = next
    showPosition(image.current, next)
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || contacts.current.size >= maximumContacts) return
    contacts.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (contacts.current.size === maximumContacts) {
      const surface = event.currentTarget
      const modal = surface.closest('[role="dialog"]')?.parentElement
      pinch.current = { ...trackBounds(surface, modal ?? undefined), zoom }
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function translate(x: number, y: number) {
    const offset = getPosition()
    moveTo(offset.x + x, offset.y + y)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = contacts.current
    const previous = active.get(event.pointerId)
    if (!previous) return

    const next = { x: event.clientX, y: event.clientY }
    active.set(event.pointerId, next)
    const gesture = pinch.current
    if (!gesture) {
      translate(next.x - previous.x, next.y - previous.y)
      return
    }

    const [first, second] = active.values()
    const other = first === next ? second : first
    if (!other) return

    const start = midpoint(previous, other)
    const end = midpoint(next, other)
    const startDistance = Math.max(minimumPinchDistance, distance(previous, other))
    const currentZoom = gesture.zoom
    const nextZoom = clampPreviewZoom(currentZoom * (distance(next, other) / startDistance))
    const factor = nextZoom / currentZoom
    gesture.zoom = nextZoom
    const { x, y, width, height } = gesture.read()
    const centerX = x + width / 2
    const centerY = y + height / 2
    const offset = getPosition()
    moveTo(end.x - centerX - factor * (start.x - centerX - offset.x),
      end.y - centerY - factor * (start.y - centerY - offset.y))
    onZoom(nextZoom)
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (!contacts.current.delete(event.pointerId)) return
    pinch.current?.dispose()
    pinch.current = null
  }

  function reset() {
    moveTo(origin.x, origin.y)
  }

  return { getPosition, moveTo, start, move, finish, translate, reset }
}
