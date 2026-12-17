import {
  createContext, useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState,
  type MouseEvent, type ReactNode, type TouchEvent, type UIEvent,
} from "react"
import { usePreventScroll } from "react-aria/usePreventScroll"
import { OverlayTriggerStateContext } from "react-aria-components/Dialog"
import { Sheet, SheetBackdrop, SheetOverlay } from "react-aria-components/Sheet"

import { revealControl } from "@/shared/input"
import type { Subscription } from "@/shared/observe"

import { observeSheetDragViewport } from "./sheet-drag-viewport"
import "./mobile-sheet.css"

const initialSnap = ["var(--sheet-initial-height)"]
const initialScroll = { behavior: "instant", block: "start", inline: "nearest", container: "nearest" } as const
const openingDuration = 64
const overlayStyle = { pointerEvents: "none" } as const
const InstantDismissContext = createContext<(() => void) | undefined>(undefined)
const ExpansionContext = createContext(false)

type MobileSheetProps = {
  className: string
  isOpen?: boolean
  onOpenChange?: (open: boolean) => void
  onExitComplete?: () => void
  closePolicy?: "allowed" | "outside-blocked" | "locked"
  children: ReactNode
}

type SheetTouch = { start: HTMLSpanElement; closeRequested: boolean }
type SnapRecovery = { marker: HTMLSpanElement; requested: boolean }
type FocusObservation = Subscription & { reveal: () => void }

function measureElements(
  elements: readonly HTMLElement[],
  onMeasured: (rects: ReadonlyMap<HTMLElement, DOMRectReadOnly>) => void,
): Subscription {
  let active = true
  const rects = new Map<HTMLElement, DOMRectReadOnly>()
  const observer = new IntersectionObserver((entries) => {
    if (!active) return
    for (const entry of entries) {
      if (entry.target instanceof HTMLElement) {
        rects.set(entry.target, entry.boundingClientRect)
      }
    }
    if (rects.size >= elements.length) {
      active = false
      observer.disconnect()
      onMeasured(rects)
    }
  })
  for (const element of elements) observer.observe(element)
  return {
    unsubscribe() {
      if (!active) return
      active = false
      observer.disconnect()
    },
  }
}

function findSheetScroller(container: HTMLElement | null): HTMLElement | null {
  if (!container) return null
  if (container.matches("[data-sheet-scroll]")) return container
  return container.querySelector<HTMLElement>("[data-sheet-scroll]") ?? container
}

function readLayoutTop(element: HTMLElement, stopAt: HTMLElement | null): number {
  let top = 0
  let current: HTMLElement | null = element
  while (current && current !== stopAt) {
    top += current.offsetTop
    current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null
  }
  return top
}

function readViewportTop(element: HTMLElement, container: HTMLElement | null): number {
  const scroller = findSheetScroller(container)
  if (!scroller) return readLayoutTop(element, null) - window.scrollY
  return readLayoutTop(element, scroller) - scroller.scrollTop
}

function atSnap(marker: HTMLElement, scroller: HTMLElement | null) {
  return Math.abs(readViewportTop(marker, scroller) - window.innerHeight) <= 1
}

function animateOpening(
  scroller: HTMLElement, surface: HTMLElement, marker: HTMLElement, onSettled: () => void,
): Subscription | undefined {
  const edge = window.innerHeight
  const current = scroller.scrollTop
  const to = current + (readViewportTop(marker, scroller) - edge)
  const distanceToVisibleEdge = readViewportTop(surface, scroller) - (edge - 1)
  const from = current + Math.max(1, distanceToVisibleEdge)

  if (from >= to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    marker.scrollIntoView(initialScroll)
    onSettled()
    return
  }

  const snap = scroller.style.scrollSnapType
  let frame = 0
  let running = true

  function unsubscribe() {
    if (!running) return
    running = false
    cancelAnimationFrame(frame)
    if (scroller.style.scrollSnapType === "none") scroller.style.scrollSnapType = snap
    surface.removeEventListener("touchmove", unsubscribe)
    window.removeEventListener("resize", finish)
  }

  function finish() {
    unsubscribe()
    marker.scrollIntoView(initialScroll)
    onSettled()
  }

  scroller.style.scrollSnapType = "none"
  scroller.scrollTo({ top: from, behavior: "instant" })
  surface.addEventListener("touchmove", unsubscribe, { passive: true })
  window.addEventListener("resize", finish, { passive: true })
  const started = performance.now()

  function move(now: number) {
    const progress = Math.max(0, (now - started) / openingDuration)
    if (progress >= 1) {
      finish()
      return
    }

    const easing = 3 - (2 * progress)
    const eased = (progress * progress) * easing
    const top = from + ((to - from) * eased)
    scroller.scrollTo({ top, behavior: "instant" })
    frame = requestAnimationFrame(move)
  }

  frame = requestAnimationFrame(move)
  return { unsubscribe }
}

export function useMobileSheetDismiss() {
  return useContext(InstantDismissContext)
}

export function useMobileSheetExpanded() {
  return useContext(ExpansionContext)
}

function findScrollableBodies(active: HTMLElement, sheet: HTMLElement): HTMLElement[] {
  const bodies: HTMLElement[] = []
  for (let body = active.parentElement; body && (body !== sheet); body = body.parentElement) {
    if ((body.scrollHeight > body.clientHeight) && (getComputedStyle(body).overflowY !== "visible")) {
      bodies.push(body)
    }
  }
  return bodies
}

function observeFocus(sheet: HTMLDivElement): FocusObservation | undefined {
  const viewport = sheet.ownerDocument.defaultView?.visualViewport
  if (!viewport) return

  const initialHeight = viewport.height
  let frame = 0
  let pending: Subscription | undefined

  function disconnect() {
    pending?.unsubscribe()
    pending = undefined
  }

  const reveal = () => {
    frame = 0
    disconnect()
    const active = sheet.ownerDocument.activeElement
    if (!(active instanceof HTMLElement) || !sheet.contains(active)) return

    const keyboardOccludes = viewport.height < initialHeight || viewport.height < window.innerHeight
    if (!keyboardOccludes && !active.matches(":focus-visible")) return

    const bodies = findScrollableBodies(active, sheet)
    if (!bodies.length) return

    const control = active.closest<HTMLElement>(".unit-field") ?? active
    pending = measureElements([control, ...bodies], (rects) => {
      pending = undefined
      if (sheet.ownerDocument.activeElement !== active) return
      const bounds = rects.get(control)
      if (!bounds) return
      const visibleBottom = viewport.offsetTop + viewport.height
      for (const body of bodies) {
        const area = rects.get(body)
        if (!area) continue
        const top = Math.max(area.top, viewport.offsetTop)
        const bottom = Math.min(area.bottom, visibleBottom)
        if (bottom > top && revealControl(body, new DOMRect(0, top, 0, bottom - top), bounds)) return
      }
    })
  }

  const scheduleReveal = () => {
    if (!frame) frame = requestAnimationFrame(reveal)
  }
  sheet.addEventListener("focusin", scheduleReveal)
  viewport.addEventListener("resize", scheduleReveal, { passive: true })
  return {
    reveal: scheduleReveal,
    unsubscribe() {
      cancelAnimationFrame(frame)
      disconnect()
      sheet.removeEventListener("focusin", scheduleReveal)
      viewport.removeEventListener("resize", scheduleReveal)
    },
  }
}

export function MobileSheet({
  className, isOpen, onOpenChange, onExitComplete, closePolicy = "allowed", children,
}: MobileSheetProps) {
  const trigger = useContext(OverlayTriggerStateContext)
  const open = isOpen ?? trigger?.isOpen ?? false
  const locked = closePolicy === "locked"
  const requestOpen = onOpenChange ?? trigger?.setOpen
  const [immediate, setImmediate] = useState(false)
  const [mounted, setMounted] = useState(false)
  const overlay = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const expandedAnchor = useRef<HTMLSpanElement>(null)
  const entered = useRef(false)
  const opening = useRef<Subscription>(null)
  const focusObservation = useRef<FocusObservation | undefined>(undefined)
  const touch = useRef<SheetTouch>(null)
  const recovering = useRef<SnapRecovery>(null)
  const recoveryFrame = useRef(0)
  const wasMounted = useRef(false)
  const wasLocked = useRef(locked)
  const finishExit = useEffectEvent(() => onExitComplete?.())
  const dismissRecoveringEscape = useEffectEvent(() => {
    if (locked || !recovering.current) return
    clearRecovery()
    requestOpen?.(false)
  })

  useLayoutEffect(() => {
    if (!open || !immediate) return
    let active = true
    queueMicrotask(() => {
      if (active) setImmediate(false)
    })
    return () => {
      active = false
    }
  }, [open, immediate])

  useEffect(() => {
    if (!mounted) return
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissRecoveringEscape()
    }
    document.addEventListener("keydown", dismissOnEscape, true)
    return () => {
      document.removeEventListener("keydown", dismissOnEscape, true)
    }
  }, [mounted])

  useEffect(() => {
    if (mounted) {
      wasMounted.current = true
      return
    }
    if (open || !wasMounted.current) return

    wasMounted.current = false
    const frame = requestAnimationFrame(() => finishExit())
    return () => cancelAnimationFrame(frame)
  }, [open, mounted])

  usePreventScroll({ isDisabled: !(open || mounted) })

  useLayoutEffect(() => {
    if (open) return
    opening.current?.unsubscribe()
    opening.current = null
    const active = sheet.current?.ownerDocument.activeElement
    const dialog = active?.closest<HTMLElement>('[role="dialog"]')
    if (dialog && sheet.current?.contains(dialog) && active?.matches(":focus-visible")) {
      dialog.focus({ preventScroll: true })
    }
  }, [open])

  useLayoutEffect(() => {
    const changed = wasLocked.current !== locked
    wasLocked.current = locked
    if (!changed || !open || touch.current) return

    opening.current?.unsubscribe()
    opening.current = null
    const marker = sheet.current?.hasAttribute("data-expanded") ? expandedAnchor.current : anchor.current
    if (marker && !atSnap(marker, overlay.current)) marker.scrollIntoView(initialScroll)
  }, [locked, open])

  const clearRecovery = useCallback(() => {
    recovering.current = null
    cancelAnimationFrame(recoveryFrame.current)
    recoveryFrame.current = 0
  }, [])

  const restoreSnap = useCallback(() => {
    const recovery = recovering.current
    if (!recovery || recovery.requested) return
    recovery.requested = true
    recovery.marker.scrollIntoView(initialScroll)
  }, [])

  const bindOverlay = useCallback((element: HTMLDivElement | null) => {
    if (!element) return

    overlay.current = element
    const settleRecovery = (event: Event) => {
      const recovery = recovering.current
      if (!recovery) return
      if ((event.target instanceof Node) && sheet.current?.contains(event.target)) return
      if (atSnap(recovery.marker, overlay.current)) {
        clearRecovery()
        return
      }
      recovery.requested = false
      restoreSnap()
    }
    element.addEventListener("scrollend", settleRecovery, true)
    entered.current = false
    setMounted(true)
    return () => {
      overlay.current = null
      element.removeEventListener("scrollend", settleRecovery, true)
      opening.current?.unsubscribe()
      opening.current = null
      touch.current = null
      clearRecovery()
      setMounted(false)
    }
  }, [clearRecovery, restoreSnap])

  const bindSheet = useCallback((element: HTMLDivElement | null) => {
    if (!element) return
    sheet.current = element
    const focus = observeFocus(element)
    focusObservation.current = focus
    const drag = observeSheetDragViewport(element)
    return () => {
      sheet.current = null
      focusObservation.current = undefined
      focus?.unsubscribe()
      drag?.unsubscribe()
    }
  }, [])

  function dismiss() {
    if (!open || locked) return
    clearRecovery()
    setImmediate(true)
    requestOpen?.(false)
  }

  function dismissOutside(event: MouseEvent<HTMLDivElement>) {
    if ((closePolicy === "allowed") && (event.target === backdrop.current)) dismiss()
  }

  function changeOpen(next: boolean) {
    if (!next) {
      if (locked || recovering.current) return
      if (touch.current) {
        touch.current.closeRequested = true
        return
      }
      const surface = sheet.current
      if (surface && (readViewportTop(surface, overlay.current) >= window.innerHeight)) setImmediate(true)
    }
    requestOpen?.(next)
  }

  function startTouch(event: TouchEvent<HTMLDivElement>) {
    if ((event.touches.length !== 1) || touch.current) return
    const marker = sheet.current?.hasAttribute("data-expanded") ? expandedAnchor.current : anchor.current
    if (!marker) return
    clearRecovery()
    touch.current = { start: marker, closeRequested: false }
  }

  function finishTouch(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length || !touch.current) return
    const current = touch.current
    touch.current = null
    if (current.closeRequested) changeOpen(false)
  }

  function cancelTouch(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length || !touch.current) return
    const marker = touch.current.start
    touch.current = null
    if (atSnap(marker, overlay.current)) return

    clearRecovery()
    recovering.current = { marker, requested: false }
    recoveryFrame.current = requestAnimationFrame(() => {
      recoveryFrame.current = requestAnimationFrame(restoreSnap)
    })
  }

  function settleOpening(event: UIEvent<HTMLDivElement>) {
    const target = event.target
    const surface = sheet.current
    if (!(target instanceof HTMLElement) || !surface || !open || surface.contains(target)) return
    if (recovering.current) {
      restoreSnap()
      return
    }
    if (entered.current || touch.current || !anchor.current) return
    if (!event.currentTarget.hasAttribute("data-entering")) return
    entered.current = true
    opening.current = animateOpening(target, surface, anchor.current, () => focusObservation.current?.reveal()) ?? null
  }

  if (!open && immediate) return null

  return (
    <InstantDismissContext value={dismiss}>
      <SheetOverlay ref={bindOverlay} className={className} style={overlayStyle} snapPoints={initialSnap} isOpen={open}
        onOpenChange={changeOpen} onClick={dismissOutside} onScrollCapture={settleOpening}
        preventDismissal={locked} shouldCloseOnInteractOutside={() => false}>
        <SheetBackdrop ref={backdrop} className="aria-mobile-sheet-backdrop" data-react-aria-top-layer="" aria-hidden="true" />
        <Sheet ref={bindSheet} className="aria-mobile-sheet" overscrollPadding
          onTouchStart={startTouch} onTouchEnd={finishTouch} onTouchCancel={cancelTouch}
          render={(domProps) => <div {...domProps} role="region" aria-label="하단 시트" />}>
          {({ isExpanded }) => (
            <ExpansionContext value={isExpanded}>
              <span ref={anchor} className="aria-mobile-sheet-anchor" aria-hidden="true" />
              <span ref={expandedAnchor} className="aria-mobile-sheet-anchor aria-mobile-sheet-anchor-expanded" aria-hidden="true" />
              <span className="aria-mobile-sheet-grip mobile-sheet-grip" aria-hidden="true" />
              {children}
            </ExpansionContext>
          )}
        </Sheet>
      </SheetOverlay>
    </InstantDismissContext>
  )
}
