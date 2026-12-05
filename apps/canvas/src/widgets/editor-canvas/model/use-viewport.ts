import type { Selection } from "./selection"
import { useCallback, useEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import type Konva from "konva"
import type { Rect } from "@/entities/project"
import { listenForPinch, trackBounds, wheelUnitInPixels } from "@/shared/input"

import { sceneBounds } from "./scene-layers"
import { classifyPointerStart, fitViewport, initialViewport, shouldCancelGesture, zoomTo, type Point, type Viewport } from "./viewport"

const wheelRate = 0.002
const zoomStep = 1.25
const tapSlop = 6
const wheelPixelSteps = [40, 100, 120]

type Contact = {
  point: Point
  origin: Point
  hit?: Selection
  memoId?: string
  tapDistance: number
  pan: boolean
  moved: boolean
}

type FitTarget = { area: Rect; panel?: Rect }

function isWheelZoom(event: WheelEvent, deltaMode: number) {
  if (event.deltaY === 0) return false
  if (event.ctrlKey || event.metaKey) return true
  if (event.deltaX !== 0) return false
  if (deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return true
  return wheelPixelSteps.some((step) => event.deltaY % step === 0)
}

function center(a: Point, b: Point) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function scaled(current: Viewport, point: Point, factor: number) {
  return zoomTo(current, point, current.scale * factor)
}

export function useViewport(selected: Selection | undefined, select: (target: Selection | undefined) => void,
  stageReady: boolean, shortcutsEnabled: boolean, onMemoTap?: (memoId: string) => void, viewportGesturesEnabled = true) {
  const stage = useRef<Konva.Stage>(null)
  const contacts = useRef(new Map<number, Contact>())
  const pointerBounds = useRef<ReturnType<typeof trackBounds>>(null)
  const suspended = useRef<Konva.Node[]>([])
  const cancelled = useRef(false)
  const space = useRef(false)
  const pinch = useRef<ReturnType<typeof listenForPinch>>(null)
  const [view, setView] = useState<Viewport>(initialViewport)
  const [hand, setHand] = useState(false)
  const dragCancelled = useCallback(() => cancelled.current, [])
  const readViewportGesturesEnabled = useEffectEvent(() => viewportGesturesEnabled)
  const stopTrackingPointer = useCallback(() => {
    const tracking = pointerBounds.current
    pointerBounds.current = null
    tracking?.unsubscribe()
  }, [])

  useEffect(() => {
    if (!shortcutsEnabled) return
    const clear = () => { space.current = false }
    function start(event: KeyboardEvent) {
      if (event.code !== "Space" || event.defaultPrevented) return
      const target = event.target
      if (target !== document.body) return
      space.current = true
    }
    function release(event: KeyboardEvent) {
      if (event.code === "Space") clear()
    }
    window.addEventListener("keydown", start)
    window.addEventListener("keyup", release)
    window.addEventListener("blur", clear)
    return () => {
      clear()
      window.removeEventListener("keydown", start)
      window.removeEventListener("keyup", release)
      window.removeEventListener("blur", clear)
    }
  }, [shortcutsEnabled])

  useEffect(() => {
    const canvas = stage.current
    if (!stageReady || !canvas) return
    const active = contacts.current
    const surface = canvas.container()
    const listener = listenForPinch(surface, (factor, event, readBounds) => {
      if (!readViewportGesturesEnabled()) return
      const rect = readBounds()
      const x = "clientX" in event && typeof event.clientX === "number" ? event.clientX - rect.left : rect.width / 2
      const y = "clientY" in event && typeof event.clientY === "number" ? event.clientY - rect.top : rect.height / 2
      setView((current) => scaled(current, { x, y }, factor))
    })
    pinch.current = listener
    return () => {
      pinch.current = null
      listener.unsubscribe()
      active.clear()
      stopTrackingPointer()
    }
  }, [stageReady, stopTrackingPointer])

  function local(event: { clientX: number; clientY: number }) {
    const rect = pointerBounds.current?.read()
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) }
  }

  function suspend(node: Konva.Node | undefined) {
    if (!node?.draggable()) return
    suspended.current.push(node)
    node.draggable(false)
  }

  function cancelDrags() {
    cancelled.current = true
    for (const node of stage.current?.find(".placement, .resize-handle") ?? []) suspend(node)
  }

  function hitTarget(shape: Konva.Node | null | undefined): Selection | undefined {
    const placementId = shape?.getAttr("placementId")
    if (typeof placementId === "string") return placementId
    return shape?.findAncestor(".placement", true)?.id() || undefined
  }

  function down(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const active = contacts.current
    if (!active.size) {
      const surface = stage.current?.container()
      if (surface) pointerBounds.current = trackBounds(surface)
      for (const node of suspended.current) if (node.getStage()) node.draggable(!hand)
      suspended.current = []
      cancelled.current = false
    }
    const point = local(event)
    const shape = stage.current?.getIntersection(point)
    const placement = shape?.findAncestor(".placement", true)
    const handle = shape?.hasName("resize-handle") ? shape : undefined
    const hit = hitTarget(shape)
    const handMode = hand || space.current
    const touch = event.pointerType === "touch"
    const memoId = touch && onMemoTap && shape?.hasName("memo") ? shape.id() : undefined
    const tapDistance = memoId && placement ? Math.min(placement.dragDistance(), tapSlop) : tapSlop
    const pointerStart = classifyPointerStart({
      hit: hit ? { kind: handle ? "resize" : "asset", id: hit } : undefined,
      selected,
      touch,
      handMode,
    })
    active.set(event.pointerId, { point, origin: point, hit, memoId, tapDistance, pan: pointerStart.action === "pan", moved: false })
    if (shouldCancelGesture("down", active.size)) {
      cancelDrags()
    } else {
      if (pointerStart.select) select(pointerStart.select)
      if (pointerStart.action === "pan") {
        suspend(placement)
        suspend(handle)
      }
    }
    // Capture on the native canvas target so Konva still receives compatibility events.
    if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId)
  }

  function move(event: ReactPointerEvent<HTMLDivElement>) {
    const active = contacts.current
    const contact = active.get(event.pointerId)
    if (!contact) return
    const point = local(event)
    const previous = contact.point
    if ((point.x === previous.x) && (point.y === previous.y)) return
    contact.point = point
    contact.moved ||= distance(contact.origin, point) >= contact.tapDistance
    if (active.size === 2) {
      const other = [...active.entries()].find(([id]) => id !== event.pointerId)?.[1]
      if (!other || !viewportGesturesEnabled) return
      const before = center(previous, other.point)
      const after = center(point, other.point)
      const span = distance(previous, other.point)
      const factor = span ? distance(point, other.point) / span : 1
      setView((current) => {
        const zoomed = scaled(current, before, factor)
        return { ...zoomed, x: zoomed.x + (after.x - before.x), y: zoomed.y + (after.y - before.y) }
      })
    } else if (active.size === 1 && (contact.pan || cancelled.current) && viewportGesturesEnabled) {
      setView((current) => ({ ...current, x: current.x + (point.x - previous.x), y: current.y + (point.y - previous.y) }))
    }
  }

  function end(event: ReactPointerEvent<HTMLDivElement>) {
    const active = contacts.current
    const contact = active.get(event.pointerId)
    if (!contact) return
    active.delete(event.pointerId)
    try {
      const phase = event.type === "pointerup" ? "up" : "cancel"
      if (shouldCancelGesture(phase, active.size)) {
        cancelDrags()
        return
      }
      if (cancelled.current || contact.moved || hand || space.current) return
      if (event.pointerType === "touch" || !contact.hit) {
        const point = local(event)
        if (distance(contact.origin, point) >= contact.tapDistance) return
        const shape = stage.current?.getIntersection(point)
        const released = hitTarget(shape)
        if (shape?.hasName("resize-handle")) return
        if (contact.hit !== released) return
        select(released)
        if (contact.memoId && shape?.hasName("memo") && shape.id() === contact.memoId) {
          onMemoTap?.(contact.memoId)
        }
      }
    } finally {
      if (!active.size) stopTrackingPointer()
    }
  }

  function wheel(event: WheelEvent) {
    if (!viewportGesturesEnabled) return
    const browserZoom = event.ctrlKey || event.metaKey
    if (browserZoom && event.cancelable) event.preventDefault()
    if (browserZoom && pinch.current?.active) return
    const { deltaMode } = event
    const unit = wheelUnitInPixels(deltaMode, () => stage.current?.height() ?? 1)
    if (!isWheelZoom(event, deltaMode)) {
      setView((current) => ({ ...current, x: current.x - event.deltaX * unit, y: current.y - event.deltaY * unit }))
      return
    }
    const point = stage.current?.getPointerPosition()
    if (!point) return
    const factor = Math.exp(-event.deltaY * unit * wheelRate)
    setView((current) => scaled(current, point, factor))
  }

  function canvasCenter() {
    const canvas = stage.current
    if (!canvas) return undefined
    return { x: canvas.width() / 2, y: canvas.height() / 2 }
  }

  function zoom(inward: boolean) {
    if (!viewportGesturesEnabled) return
    const point = canvasCenter()
    if (!point) return
    setView((current) => zoomTo(current, point, current.scale * (inward ? zoomStep : 1 / zoomStep)))
  }

  const fit = useCallback((readTarget: () => FitTarget | undefined) => {
    if (!viewportGesturesEnabled) return
    const bounds = sceneBounds(stage.current)
    if (!stage.current || !bounds?.width || !bounds.height) {
      setView(initialViewport)
      return
    }
    const target = readTarget()
    if (target) setView(fitViewport(bounds, target.area, target.panel))
  }, [viewportGesturesEnabled])

  return {
    stage, view, hand, setHand, down, move, end, wheel, zoom, fit,
    dragCancelled,
    setSpace: (pressed: boolean) => { space.current = pressed },
  }
}
