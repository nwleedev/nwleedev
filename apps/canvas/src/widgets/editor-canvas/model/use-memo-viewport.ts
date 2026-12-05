import { useMemo, useSyncExternalStore, type RefObject } from "react"

import { observeMemoCaret, type MemoCaretLine } from "@/features/edit-project"
import type { Subscription } from "@/shared/observe"

type ViewportSize = Pick<VisualViewport, "height" | "width" | "scale">

const keyboardMinHeight = 80
const viewportWidthTolerance = 2
const viewportScaleTolerance = 0.01

function sheetContainsCaretX(sheet: DOMRectReadOnly, caret: MemoCaretLine) {
  if (sheet.right <= caret.clientLeft || sheet.left >= caret.clientRight) return false
  if (sheet.left <= caret.clientLeft && sheet.right >= caret.clientRight) return true
  const x = caret.readClientX()
  return x >= sheet.left && x < sheet.right
}

export function readMemoViewport(): ViewportSize | undefined {
  const viewport = window.visualViewport
  if (!viewport) return undefined
  const { height, width, scale } = viewport
  return { height, width, scale }
}

function observeMemoViewport(
  canvas: RefObject<HTMLDivElement | null>,
  input: RefObject<HTMLTextAreaElement | null>,
  inspector: RefObject<HTMLElement | null>,
  initial: ViewportSize | undefined,
  origin: number | undefined,
  scale: number,
) {
  let offset = 0

  function observe(change: () => void): Subscription | undefined {
    const element = canvas.current
    const field = input.current
    const sheet = inspector.current
    const viewport = window.visualViewport
    if (!initial || !element || !field || !viewport || origin === undefined) return
    const listeners = new AbortController()
    const options = { passive: true, signal: listeners.signal }
    let canvasBounds: DOMRectReadOnly | undefined
    let sheetBounds: DOMRectReadOnly | undefined
    let caret: MemoCaretLine | undefined
    let caretSubscription: Subscription | undefined
    let frame: number | undefined

    const publish = (next: number) => {
      if (offset === next) return
      offset = next
      change()
    }

    const clearCaret = () => {
      caretSubscription?.unsubscribe()
      caretSubscription = undefined
      caret = undefined
    }

    const update = () => {
      if (listeners.signal.aborted || !canvasBounds) return
      const keyboardHeight = (initial.height - viewport.height) * viewport.scale
      const sameWidth = Math.abs(initial.width - viewport.width) < viewportWidthTolerance
      const sameScale = Math.abs(initial.scale - viewport.scale) < viewportScaleTolerance
      const editing = field.ownerDocument.activeElement === field
      const keyboardOpen = keyboardHeight > keyboardMinHeight && sameWidth && sameScale
      if (!editing || !keyboardOpen) {
        clearCaret()
        publish(0)
        return
      }
      caretSubscription ??= observeMemoCaret(field, scale, (line) => {
        caret = line
        update()
      })
      if (!caret) return
      const top = Math.max(0, viewport.offsetTop - canvasBounds.top)
      const adjustedOrigin = origin + offset
      const caretBottom = adjustedOrigin + caret.bottom
      const caretTop = adjustedOrigin + caret.top
      const viewportBottom = viewport.offsetTop + viewport.height
      let bottom = Math.min(canvasBounds.bottom, viewportBottom) - canvasBounds.top
      if (sheet?.dataset.open === "true" && sheetBounds?.height) {
        const sheetTop = sheetBounds.top - canvasBounds.top
        if (sheetTop < caretBottom && sheetContainsCaretX(sheetBounds, caret)) bottom = Math.min(bottom, sheetTop)
      }
      if (bottom <= top) return
      if (caretBottom > bottom) publish(offset - (caretBottom - bottom))
      else if (caretTop < top) publish(offset + (top - caretTop))
    }

    const schedule = () => {
      if (listeners.signal.aborted) return
      frame ??= requestAnimationFrame(() => {
        frame = undefined
        update()
      })
    }
    const bounds = new IntersectionObserver((entries) => {
      if (listeners.signal.aborted) return
      for (const entry of entries) {
        if (entry.target === element) canvasBounds = entry.boundingClientRect
        else if (entry.target === sheet) sheetBounds = entry.boundingClientRect
      }
      update()
    })
    const refreshBounds = () => {
      if (listeners.signal.aborted) return
      bounds.takeRecords()
      bounds.unobserve(element)
      bounds.observe(element)
      if (sheet) {
        bounds.unobserve(sheet)
        bounds.observe(sheet)
      }
    }
    bounds.observe(element)
    const resize = new ResizeObserver(refreshBounds)
    resize.observe(element)
    if (sheet) {
      bounds.observe(sheet)
      resize.observe(sheet)
    }
    window.addEventListener("resize", refreshBounds, options)
    window.addEventListener("scroll", refreshBounds, options)
    viewport.addEventListener("resize", refreshBounds, options)
    viewport.addEventListener("scroll", refreshBounds, options)
    field.addEventListener("focus", schedule, options)
    field.addEventListener("blur", schedule, options)

    return {
      unsubscribe() {
        if (listeners.signal.aborted) return
        listeners.abort()
        if (frame !== undefined) cancelAnimationFrame(frame)
        bounds.disconnect()
        bounds.takeRecords()
        resize.disconnect()
        clearCaret()
      },
    }
  }

  function subscribe(change: () => void) {
    return observe(change)?.unsubscribe ?? (() => {})
  }

  return { subscribe, getOffset: () => offset }
}

export function useMemoViewportOffset(
  canvas: RefObject<HTMLDivElement | null>,
  input: RefObject<HTMLTextAreaElement | null>,
  inspector: RefObject<HTMLElement | null>,
  initial: ViewportSize | undefined,
  origin: number | undefined,
  scale: number,
) {
  const observer = useMemo(
    () => observeMemoViewport(canvas, input, inspector, initial, origin, scale),
    [canvas, input, inspector, initial, origin, scale],
  )
  return useSyncExternalStore(observer.subscribe, observer.getOffset)
}
