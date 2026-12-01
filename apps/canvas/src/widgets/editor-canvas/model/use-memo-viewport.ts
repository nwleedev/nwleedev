import { useMemo, useSyncExternalStore, type RefObject } from "react"

import { observeMemoCaret, type MemoCaretLine } from "@/features/edit-project"

type ViewportSize = Pick<VisualViewport, "height" | "width" | "scale">

const keyboardMinHeight = 80
const viewportWidthTolerance = 2
const viewportScaleTolerance = 0.01

export function readMemoViewport(): ViewportSize | undefined {
  const viewport = window.visualViewport
  if (!viewport) return undefined
  const { height, width, scale } = viewport
  return { height, width, scale }
}

function observeMemoViewport(
  canvas: RefObject<HTMLDivElement | null>,
  input: RefObject<HTMLTextAreaElement | null>,
  initial: ViewportSize | undefined,
  origin: number | undefined,
  scale: number,
) {
  let offset = 0

  function subscribe(change: () => void) {
    const element = canvas.current
    const field = input.current
    const viewport = window.visualViewport
    if (!initial || !element || !field || !viewport || origin === undefined) return () => {}
    const listeners = new AbortController()
    const options = { passive: true, signal: listeners.signal }
    let canvasBounds: DOMRectReadOnly | undefined
    let caret: MemoCaretLine | undefined
    let stopObservingCaret: (() => void) | undefined
    let frame: number | undefined

    const publish = (next: number) => {
      if (offset === next) return
      offset = next
      change()
    }

    const update = () => {
      if (!canvasBounds) return
      const keyboardHeight = (initial.height - viewport.height) * viewport.scale
      const sameWidth = Math.abs(initial.width - viewport.width) < viewportWidthTolerance
      const sameScale = Math.abs(initial.scale - viewport.scale) < viewportScaleTolerance
      const editing = field.ownerDocument.activeElement === field
      const keyboardOpen = keyboardHeight > keyboardMinHeight && sameWidth && sameScale
      if (!editing || !keyboardOpen) {
        stopObservingCaret?.()
        stopObservingCaret = undefined
        caret = undefined
        publish(0)
        return
      }
      stopObservingCaret ??= observeMemoCaret(field, scale, (line) => {
        caret = line
        update()
      })
      if (!caret) return
      const top = Math.max(0, viewport.offsetTop - canvasBounds.top)
      const viewportBottom = viewport.offsetTop + viewport.height
      const bottom = Math.min(canvasBounds.bottom, viewportBottom) - canvasBounds.top
      if (bottom <= top) return
      const adjustedOrigin = origin + offset
      const caretBottom = adjustedOrigin + caret.bottom
      const caretTop = adjustedOrigin + caret.top
      if (caretBottom > bottom) publish(offset - (caretBottom - bottom))
      else if (caretTop < top) publish(offset + (top - caretTop))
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
    viewport.addEventListener("resize", schedule, options)
    viewport.addEventListener("scroll", schedule, options)
    field.addEventListener("focus", schedule, options)
    field.addEventListener("blur", schedule, options)

    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      bounds.disconnect()
      resize.disconnect()
      listeners.abort()
      stopObservingCaret?.()
    }
  }

  return { subscribe, getOffset: () => offset }
}

export function useMemoViewportOffset(
  canvas: RefObject<HTMLDivElement | null>,
  input: RefObject<HTMLTextAreaElement | null>,
  initial: ViewportSize | undefined,
  origin: number | undefined,
  scale: number,
) {
  const observer = useMemo(
    () => observeMemoViewport(canvas, input, initial, origin, scale),
    [canvas, input, initial, origin, scale],
  )
  return useSyncExternalStore(observer.subscribe, observer.getOffset)
}
