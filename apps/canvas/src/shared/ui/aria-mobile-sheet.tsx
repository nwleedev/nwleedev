import {
  createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState,
  type MouseEvent, type ReactNode, type TouchEvent, type UIEvent,
} from "react"
import { usePreventScroll } from "react-aria/usePreventScroll"
import { Sheet, SheetBackdrop, SheetOverlay } from "react-aria-components/Sheet"

import { revealControl } from "@/shared/input"
import type { Subscription } from "@/shared/observe"

import { observeSheetDragViewport } from "./sheet-drag-viewport"
import "./aria-mobile-sheet.css"

const initialSnap = ["var(--sheet-initial-height)"]
const initialScroll = { behavior: "instant", block: "start", inline: "nearest", container: "nearest" } as const
const overlayStyle = { pointerEvents: "none" } as const
const InstantDismissContext = createContext<(() => void) | undefined>(undefined)
const ExpansionContext = createContext(false)

type AriaMobileSheetProps = {
  className: string
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  onExitComplete?: () => void
  children: ReactNode
}

type SheetTouch = { start: HTMLSpanElement; closeRequested: boolean }
type SnapRecovery = { marker: HTMLSpanElement; requested: boolean }

function atSnap(marker: HTMLElement) {
  return Math.abs(marker.getBoundingClientRect().top - window.innerHeight) <= 1
}

export function useAriaMobileSheetDismiss() {
  return useContext(InstantDismissContext)
}

export function useAriaMobileSheetExpanded() {
  return useContext(ExpansionContext)
}

function observeFocus(sheet: HTMLDivElement): Subscription | undefined {
  const viewport = sheet.ownerDocument.defaultView?.visualViewport
  if (!viewport) return

  const initialHeight = viewport.height
  let frame = 0

  const reveal = () => {
    frame = 0
    const active = sheet.ownerDocument.activeElement
    if (!(active instanceof HTMLElement) || !sheet.contains(active)) return

    const keyboardOccludes = viewport.height < initialHeight || viewport.height < window.innerHeight
    if (!keyboardOccludes && !active.matches(":focus-visible")) return

    const bounds = active.getBoundingClientRect()
    const visibleBottom = viewport.offsetTop + viewport.height
    for (let body = active.parentElement; body && body !== sheet; body = body.parentElement) {
      if (body.scrollHeight <= body.clientHeight || getComputedStyle(body).overflowY === "visible") continue
      const area = body.getBoundingClientRect()
      const top = Math.max(area.top, viewport.offsetTop)
      const bottom = Math.min(area.bottom, visibleBottom)
      if (bottom > top && revealControl(body, new DOMRect(0, top, 0, bottom - top), bounds)) return
    }
  }

  const scheduleReveal = () => {
    if (!frame) frame = requestAnimationFrame(reveal)
  }
  sheet.addEventListener("focusin", scheduleReveal)
  viewport.addEventListener("resize", scheduleReveal, { passive: true })
  return {
    unsubscribe() {
      cancelAnimationFrame(frame)
      sheet.removeEventListener("focusin", scheduleReveal)
      viewport.removeEventListener("resize", scheduleReveal)
    },
  }
}

export function AriaMobileSheet({ className, isOpen, onOpenChange, onExitComplete, children }: AriaMobileSheetProps) {
  const [immediate, setImmediate] = useState(false)
  const [mounted, setMounted] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const expandedAnchor = useRef<HTMLSpanElement>(null)
  const entered = useRef(false)
  const touch = useRef<SheetTouch>(null)
  const recovering = useRef<SnapRecovery>(null)
  const recoveryFrame = useRef(0)
  const wasMounted = useRef(false)
  const finishExit = useEffectEvent(() => onExitComplete?.())

  if (isOpen && immediate) setImmediate(false)

  useEffect(() => {
    if (mounted) {
      wasMounted.current = true
      return
    }
    if (isOpen || !wasMounted.current) return

    wasMounted.current = false
    const frame = requestAnimationFrame(() => finishExit())
    return () => cancelAnimationFrame(frame)
  }, [isOpen, mounted])

  usePreventScroll({ isDisabled: !(isOpen || mounted) })

  const restoreSnap = useCallback(() => {
    const recovery = recovering.current
    if (!recovery || recovery.requested) return
    recovery.requested = true
    recovery.marker.scrollIntoView(initialScroll)
  }, [])

  const bindOverlay = useCallback((element: HTMLDivElement | null) => {
    if (!element) return

    const settleRecovery = () => {
      const recovery = recovering.current
      if (!recovery) return
      if (atSnap(recovery.marker)) {
        recovering.current = null
        return
      }
      recovery.requested = false
      restoreSnap()
    }
    element.addEventListener("scrollend", settleRecovery, true)
    entered.current = false
    setMounted(true)
    return () => {
      element.removeEventListener("scrollend", settleRecovery, true)
      touch.current = null
      recovering.current = null
      cancelAnimationFrame(recoveryFrame.current)
      setMounted(false)
    }
  }, [restoreSnap])

  const bindSheet = useCallback((element: HTMLDivElement | null) => {
    if (!element) return
    sheet.current = element
    const focus = observeFocus(element)
    const drag = observeSheetDragViewport(element)
    return () => {
      sheet.current = null
      focus?.unsubscribe()
      drag?.unsubscribe()
    }
  }, [])

  function dismiss() {
    if (!isOpen) return
    setImmediate(true)
    onOpenChange(false)
  }

  function dismissOutside(event: MouseEvent<HTMLDivElement>) {
    const target = event.target
    if (!(target instanceof Node) || !event.currentTarget.contains(target)) return
    if (!sheet.current?.contains(target)) dismiss()
  }

  function changeOpen(next: boolean) {
    if (!next) {
      if (recovering.current) return
      if (touch.current) {
        touch.current.closeRequested = true
        return
      }
    }
    onOpenChange(next)
  }

  function startTouch(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length !== 1 || touch.current) return
    const marker = sheet.current?.hasAttribute("data-expanded") ? expandedAnchor.current : anchor.current
    if (!marker) return
    recovering.current = null
    cancelAnimationFrame(recoveryFrame.current)
    touch.current = { start: marker, closeRequested: false }
  }

  function finishTouch(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length || !touch.current) return
    const current = touch.current
    touch.current = null
    if (current.closeRequested) onOpenChange(false)
  }

  function cancelTouch(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length || !touch.current) return
    const marker = touch.current.start
    touch.current = null
    if (atSnap(marker)) return

    recovering.current = { marker, requested: false }
    recoveryFrame.current = requestAnimationFrame(() => {
      recoveryFrame.current = requestAnimationFrame(restoreSnap)
    })
  }

  function settleOpening(event: UIEvent<HTMLDivElement>) {
    const target = event.target
    if (!(target instanceof Node) || !isOpen || sheet.current?.contains(target)) return
    if (recovering.current) {
      restoreSnap()
      return
    }
    if (entered.current) return
    if (!anchor.current || sheet.current?.contains(target)) return
    entered.current = true
    anchor.current.scrollIntoView(initialScroll)
  }

  if (!isOpen && immediate) return null

  return (
    <InstantDismissContext value={dismiss}>
      <SheetOverlay ref={bindOverlay} className={className} style={overlayStyle} snapPoints={initialSnap} isOpen={isOpen}
        onOpenChange={changeOpen} onClick={dismissOutside} onScrollCapture={settleOpening}
        shouldCloseOnInteractOutside={() => false}>
        <SheetBackdrop className="aria-mobile-sheet-backdrop" data-react-aria-top-layer="" aria-hidden="true" />
        <Sheet ref={bindSheet} className="aria-mobile-sheet" overscrollPadding
          onTouchStart={startTouch} onTouchEnd={finishTouch} onTouchCancel={cancelTouch}>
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
