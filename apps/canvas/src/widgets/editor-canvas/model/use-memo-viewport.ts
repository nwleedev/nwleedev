import { useLayoutEffect, useMemo, useSyncExternalStore, type RefObject } from "react"

import { observeMemoCaret, type MemoCaretLine } from "@/features/edit-project"
import type { Subscription } from "@/shared/observe"

type ViewportSize = Pick<VisualViewport, "height" | "width" | "scale">

type MemoViewportConfig = {
  initial: ViewportSize | undefined
  origin: number | undefined
  scale: number
}

type ActiveViewportSession = {
  element: HTMLDivElement
  field: HTMLTextAreaElement
  sheet: HTMLElement | null
  viewport: VisualViewport
  update: () => void
  stop: () => void
}

const keyboardMinHeight = 80
const viewportWidthTolerance = 2
const viewportScaleTolerance = 0.01

function sheetContainsCaretX(sheet: DOMRectReadOnly, caret: MemoCaretLine) {
  if ((sheet.right <= caret.clientLeft) || (sheet.left >= caret.clientRight)) return false
  if ((sheet.left <= caret.clientLeft) && (sheet.right >= caret.clientRight)) return true
  const x = caret.readClientX()
  return (x >= sheet.left) && (x < sheet.right)
}

function isSameSession(
  session: ActiveViewportSession | undefined,
  element: HTMLDivElement,
  field: HTMLTextAreaElement,
  sheet: HTMLElement | null,
  viewport: VisualViewport,
): boolean {
  if (!session) return false
  if ((session.element !== element) || (session.field !== field)) return false
  return (session.sheet === sheet) && (session.viewport === viewport)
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
) {
  let offset = 0
  let config: MemoViewportConfig = { initial: undefined, origin: undefined, scale: 1 }
  let listener: (() => void) | undefined
  let activeSession: ActiveViewportSession | undefined

  function publish(next: number) {
    if (offset === next) return
    offset = next
    listener?.()
  }

  function stopSession(resetOffset: boolean) {
    activeSession?.stop()
    activeSession = undefined
    if (resetOffset) publish(0)
  }

  function startSession(
    element: HTMLDivElement,
    field: HTMLTextAreaElement,
    sheet: HTMLElement | null,
    viewport: VisualViewport,
  ): ActiveViewportSession {
    const listeners = new AbortController()
    const options = { passive: true, signal: listeners.signal }
    let canvasBounds: DOMRectReadOnly | undefined
    let sheetBounds: DOMRectReadOnly | undefined
    let caret: MemoCaretLine | undefined
    let caretSubscription: Subscription | undefined
    let caretScale: number | undefined
    let frame: number | undefined

    const clearCaret = () => {
      caretSubscription?.unsubscribe()
      caretSubscription = undefined
      caret = undefined
      caretScale = undefined
    }

    const update = () => {
      const { initial, origin, scale } = config
      if (listeners.signal.aborted) return
      if ((!initial) || (origin === undefined)) {
        clearCaret()
        publish(0)
        return
      }
      if (!canvasBounds) return
      const keyboardHeight = (initial.height - viewport.height) * viewport.scale
      const sameWidth = Math.abs(initial.width - viewport.width) < viewportWidthTolerance
      const sameScale = Math.abs(initial.scale - viewport.scale) < viewportScaleTolerance
      const editing = field.ownerDocument.activeElement === field
      const keyboardSized = (keyboardHeight > keyboardMinHeight) && sameWidth
      const keyboardOpen = keyboardSized && sameScale
      if ((!editing) || (!keyboardOpen)) {
        clearCaret()
        publish(0)
        return
      }
      if (caretSubscription && (caretScale !== scale)) {
        clearCaret()
      }
      if (!caretSubscription) {
        caretScale = scale
        caretSubscription = observeMemoCaret(field, scale, (line) => {
          caret = line
          update()
        })
      }
      if (!caret) return
      const top = Math.max(0, viewport.offsetTop - canvasBounds.top)
      const adjustedOrigin = origin + offset
      const caretBottom = adjustedOrigin + caret.bottom
      const caretTop = adjustedOrigin + caret.top
      const viewportBottom = viewport.offsetTop + viewport.height
      let bottom = Math.min(canvasBounds.bottom, viewportBottom) - canvasBounds.top
      const sheetOpen = (sheet?.dataset.open === "true") && Boolean(sheetBounds?.height)
      if (sheetOpen && sheetBounds) {
        const sheetTop = sheetBounds.top - canvasBounds.top
        if ((sheetTop < caretBottom) && sheetContainsCaretX(sheetBounds, caret)) {
          bottom = Math.min(bottom, sheetTop)
        }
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
      element,
      field,
      sheet,
      viewport,
      update,
      stop() {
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

  function syncSession() {
    if (!listener) return
    if ((!config.initial) || (config.origin === undefined)) {
      stopSession(true)
      return
    }
    const element = canvas.current
    const field = input.current
    const sheet = inspector.current
    const viewport = window.visualViewport
    const missingDom = (!element) || (!field)
    if (missingDom || (!viewport)) {
      stopSession(true)
      return
    }
    if (isSameSession(activeSession, element, field, sheet, viewport)) {
      activeSession?.update()
      return
    }
    const fieldChanged = (activeSession !== undefined) && (activeSession.field !== field)
    stopSession(fieldChanged)
    activeSession = startSession(element, field, sheet, viewport)
  }

  function setConfig(next: MemoViewportConfig) {
    config = next
    syncSession()
  }

  function subscribe(change: () => void) {
    listener = change
    syncSession()
    return () => {
      if (listener === change) {
        listener = undefined
      }
      stopSession(true)
    }
  }

  return { subscribe, setConfig, getOffset: () => offset }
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
    () => observeMemoViewport(canvas, input, inspector),
    [canvas, input, inspector],
  )
  useLayoutEffect(() => {
    observer.setConfig({ initial, origin, scale })
  }, [observer, initial, origin, scale])
  return useSyncExternalStore(observer.subscribe, observer.getOffset, observer.getOffset)
}
