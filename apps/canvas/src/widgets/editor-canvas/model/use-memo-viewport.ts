import { useMemo, useSyncExternalStore, type RefObject } from "react"

import type { Rect } from "@/entities/project"

import type { Viewport } from "./viewport"

type VisibleArea = Pick<DOMRectReadOnly, "left" | "right" | "top" | "bottom">

function observeMemoViewport(canvas: RefObject<HTMLDivElement | null>, active: boolean) {
  let area: VisibleArea | undefined

  function subscribe(change: () => void) {
    const element = canvas.current
    if (!active || !element) return () => {}

    const viewport = window.visualViewport
    const listeners = new AbortController()
    const options = { passive: true, signal: listeners.signal }
    let canvasBounds: DOMRectReadOnly | undefined
    let frame: number | undefined

    const update = () => {
      if (!canvasBounds) return
      const viewportLeft = viewport?.offsetLeft ?? 0
      const viewportTop = viewport?.offsetTop ?? 0
      const left = Math.max(0, viewportLeft - canvasBounds.left)
      const top = Math.max(0, viewportTop - canvasBounds.top)
      const viewportRight = viewportLeft + (viewport?.width ?? window.innerWidth)
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight)
      const right = Math.min(canvasBounds.right, viewportRight) - canvasBounds.left
      const bottom = Math.min(canvasBounds.bottom, viewportBottom) - canvasBounds.top
      const sameHorizontal = (area?.left === left) && (area?.right === right)
      const sameVertical = (area?.top === top) && (area?.bottom === bottom)
      if (sameHorizontal && sameVertical) return
      area = { left, top, right, bottom }
      change()
    }

    const schedule = () => {
      frame ??= requestAnimationFrame(() => {
        frame = undefined
        update()
      })
    }
    const bounds = new IntersectionObserver(([entry]) => {
      if (!entry) return
      canvasBounds = entry.boundingClientRect
      update()
    })
    const refreshBounds = () => {
      bounds.takeRecords()
      bounds.unobserve(element)
      bounds.observe(element)
    }
    bounds.observe(element)
    const resize = new ResizeObserver(refreshBounds)
    resize.observe(element)
    window.addEventListener("resize", refreshBounds, options)
    window.addEventListener("scroll", refreshBounds, options)
    viewport?.addEventListener("resize", schedule, options)
    viewport?.addEventListener("scroll", schedule, options)

    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      bounds.disconnect()
      resize.disconnect()
      listeners.abort()
    }
  }

  return { subscribe, getArea: () => area }
}

function fitAxis(position: number, size: number, scale: number, start: number, end: number) {
  const fittedSize = Math.min(size, (end - start) / scale)
  const lastPosition = end - (fittedSize * scale)
  const fittedPosition = Math.min(Math.max(position, start), lastPosition)
  return { offset: fittedPosition - position, size: fittedSize }
}

export function useMemoViewportFrame(canvas: RefObject<HTMLDivElement | null>, memo: Rect | undefined, view: Viewport) {
  const active = memo !== undefined
  const observer = useMemo(() => observeMemoViewport(canvas, active), [canvas, active])
  const area = useSyncExternalStore(observer.subscribe, observer.getArea)
  if (!memo || !area) return undefined

  const { left, right, top, bottom } = area
  if (right <= left || bottom <= top) return undefined

  const { x, y, scale } = view
  const horizontal = fitAxis(x + (memo.x * scale), memo.width, scale, left, right)
  const vertical = fitAxis(y + (memo.y * scale), memo.height, scale, top, bottom)
  return { offsetX: horizontal.offset, offsetY: vertical.offset, width: horizontal.size, height: vertical.size }
}
