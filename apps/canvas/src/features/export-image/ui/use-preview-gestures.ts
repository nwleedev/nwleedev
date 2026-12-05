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
  enabled: boolean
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
type PinchUpdate = { zoom: number; offset: Point; frame: number }

function takePinchUpdate(pending: RefObject<PinchUpdate | null>) {
  const update = pending.current
  if (!update) return null
  pending.current = null
  cancelAnimationFrame(update.frame)
  return update
}

function positionFor(contentKey: string, position: PreviewPosition | null | undefined): Point {
  return position?.contentKey === contentKey ? position : center
}

function showPosition(image: HTMLDivElement | null, { x, y }: Point) {
  image?.style.setProperty("--preview-offset", `${x}px ${y}px`)
}

export function usePreviewGestures({ contentKey, zoom, onZoom, viewport, image, position, wheelZoom, enabled }: PreviewGestures) {
  const contacts = useRef(new Map<number, Point>())
  const pinch = useRef<Pinch>(null)
  const pendingPinch = useRef<PinchUpdate>(null)
  const currentZoom = useRef(zoom)

  useLayoutEffect(() => {
    currentZoom.current = zoom
    if (position) showPosition(image.current, positionFor(contentKey, position.current))
  }, [contentKey, image, position, zoom])

  useLayoutEffect(() => {
    if (!position) return
    if (position.current?.contentKey !== contentKey) position.current = null
    const active = contacts.current
    return () => {
      active.clear()
      takePinchUpdate(pendingPinch)
      pinch.current?.unsubscribe()
      pinch.current = null
    }
  }, [contentKey, image, position])

  function getPosition() {
    return positionFor(contentKey, position?.current)
  }

  function updatePosition(x: number, y: number) {
    if (!position) return undefined
    const previous = getPosition()
    if (x === previous.x && y === previous.y) return undefined
    const next = { contentKey, x, y }
    position.current = next
    return next
  }

  function moveTo(x: number, y: number) {
    const next = updatePosition(x, y)
    if (next) showPosition(image.current, next)
  }

  function applyZoom(value: number, offset: Point) {
    if (value === currentZoom.current) {
      moveTo(offset.x, offset.y)
      return
    }
    updatePosition(offset.x, offset.y)
    currentZoom.current = value
    onZoom(value)
  }

  function flushPinch() {
    const update = takePinchUpdate(pendingPinch)
    if (update) applyZoom(update.zoom, update.offset)
  }

  function zoomTo(requestedZoom: number, from: Point = center, to: Point = from) {
    flushPinch()
    const next = clampPreviewZoom(requestedZoom)
    const offset = anchoredOffset(getPosition(), next / currentZoom.current, from, to)
    applyZoom(next, offset)
  }

  function zoomBy(factor: number, point: Point = center) {
    const previous = pendingPinch.current?.zoom ?? currentZoom.current
    zoomTo(previous * factor, point)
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
      bounds.unsubscribe()
    }
  }, [viewport, wheelZoom])

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || contacts.current.size >= maximumContacts || !enabled) return
    contacts.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (contacts.current.size === maximumContacts) {
      const surface = event.currentTarget
      const modal = surface.closest('[role="dialog"]')?.parentElement
      pinch.current = trackBounds(surface, modal ?? undefined)
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function translate(x: number, y: number) {
    flushPinch()
    const offset = getPosition()
    moveTo(offset.x + x, offset.y + y)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = contacts.current
    const previous = active.get(event.pointerId)
    if (!previous) return

    const next = { x: event.clientX, y: event.clientY }
    if (next.x === previous.x && next.y === previous.y) return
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
    const pending = pendingPinch.current
    const previousZoom = pending?.zoom ?? currentZoom.current
    const previousOffset = pending?.offset ?? getPosition()
    const nextZoom = clampPreviewZoom(previousZoom * (distance(next, other) / startDistance))
    const offset = anchoredOffset(
      previousOffset, nextZoom / previousZoom,
      relativeToCenter(start, bounds), relativeToCenter(end, bounds),
    )
    if (pending) {
      pending.zoom = nextZoom
      pending.offset = offset
      return
    }
    pendingPinch.current = { zoom: nextZoom, offset, frame: requestAnimationFrame(flushPinch) }
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (!contacts.current.delete(event.pointerId)) return
    flushPinch()
    pinch.current?.unsubscribe()
    pinch.current = null
  }

  function reset() {
    takePinchUpdate(pendingPinch)
    moveTo(center.x, center.y)
    currentZoom.current = defaultPreviewZoom
    onZoom(defaultPreviewZoom)
  }

  return { getPosition, moveTo, start, move, finish, translate, reset, zoomBy, zoomTo }
}
