import { useEffectEvent, useLayoutEffect, useRef, type PointerEvent, type RefObject } from "react"

import { trackBounds, wheelUnitInPixels } from "@/shared/input"
import { defaultPreviewZoom } from "../model/export-selection-state"
import { anchoredOffset, center, clampPreviewZoom, relativeToCenter, wheelZoomFactor, type Point } from "../model/preview-view"
import type { PreviewPosition } from "./preview-session"

type PreviewGestures = {
  contentKey: string
  zoom: number
  onZoom: (zoom: number) => void
  viewport: RefObject<HTMLDivElement | null>
  image: RefObject<HTMLDivElement | null>
  wheelZoom: boolean
  position?: RefObject<PreviewPosition | null>
}

const minimumPinchDistance = 1
const maximumContacts = 2

function midpoint(first: Point, second: Point): Point {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
}

function distance(first: Point, second: Point) {
  return Math.hypot(first.x - second.x, first.y - second.y)
}

type Pinch = ReturnType<typeof trackBounds>

function positionFor(contentKey: string, position: PreviewPosition | null | undefined): Point {
  return position?.contentKey === contentKey ? position : center
}

function showPosition(image: HTMLDivElement | null, { x, y }: Point) {
  image?.style.setProperty("--preview-offset", `${x}px ${y}px`)
}

export function usePreviewGestures({ contentKey, zoom, onZoom, viewport, image, position, wheelZoom }: PreviewGestures) {
  const contacts = useRef(new Map<number, Point>())
  const pinch = useRef<Pinch>(null)
  const currentZoom = useRef(zoom)

  useLayoutEffect(() => {
    currentZoom.current = zoom
  }, [zoom])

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

  function zoomTo(requestedZoom: number, from: Point = center, to: Point = from) {
    const previous = currentZoom.current
    const next = clampPreviewZoom(requestedZoom)
    const offset = anchoredOffset(getPosition(), next / previous, from, to)
    moveTo(offset.x, offset.y)
    if (next === previous) return
    currentZoom.current = next
    onZoom(next)
  }

  function zoomBy(factor: number, point: Point = center) {
    zoomTo(currentZoom.current * factor, point)
  }

  const scaleWithWheel = useEffectEvent((event: WheelEvent, readBounds: () => DOMRect) => {
    const { deltaMode, deltaY, clientX, clientY, ctrlKey, metaKey } = event
    if (ctrlKey || metaKey || deltaY === 0) return
    const bounds = readBounds()
    const unit = wheelUnitInPixels(deltaMode, () => bounds.height)
    const anchor = relativeToCenter({ x: clientX, y: clientY }, bounds)
    zoomBy(wheelZoomFactor(deltaY * unit), anchor)
  })

  useLayoutEffect(() => {
    const element = viewport.current
    if (!wheelZoom || !element) return
    const modal = element.closest<HTMLElement>(".image-export-modal")
    const bounds = trackBounds(element, modal ?? undefined)
    function wheel(event: WheelEvent) {
      scaleWithWheel(event, bounds.read)
    }
    element.addEventListener("wheel", wheel, { passive: true })
    return () => {
      element.removeEventListener("wheel", wheel)
      bounds.dispose()
    }
  }, [viewport, wheelZoom])

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || contacts.current.size >= maximumContacts) return
    contacts.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (contacts.current.size === maximumContacts) {
      const surface = event.currentTarget
      const modal = surface.closest('[role="dialog"]')?.parentElement
      pinch.current = trackBounds(surface, modal ?? undefined)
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
    const bounds = gesture.read()
    const nextZoom = currentZoom.current * (distance(next, other) / startDistance)
    zoomTo(nextZoom, relativeToCenter(start, bounds), relativeToCenter(end, bounds))
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (!contacts.current.delete(event.pointerId)) return
    pinch.current?.dispose()
    pinch.current = null
  }

  function reset() {
    moveTo(center.x, center.y)
    currentZoom.current = defaultPreviewZoom
    onZoom(defaultPreviewZoom)
  }

  return { getPosition, moveTo, start, move, finish, translate, reset, zoomBy, zoomTo }
}
