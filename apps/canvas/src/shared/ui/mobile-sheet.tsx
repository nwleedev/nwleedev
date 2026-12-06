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

function atSnap(marker: HTMLElement) {
  return Math.abs(marker.getBoundingClientRect().top - window.innerHeight) <= 1
}

export function useMobileSheetDismiss() {
  return useContext(InstantDismissContext)
}

export function useMobileSheetExpanded() {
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

export function MobileSheet({
  className, isOpen, onOpenChange, onExitComplete, closePolicy = "allowed", children,
}: MobileSheetProps) {
  const trigger = useContext(OverlayTriggerStateContext)
  const open = isOpen ?? trigger?.isOpen ?? false
  const locked = closePolicy === "locked"
  const requestOpen = onOpenChange ?? trigger?.setOpen
  const [immediate, setImmediate] = useState(false)
  const [mounted, setMounted] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const expandedAnchor = useRef<HTMLSpanElement>(null)
  const entered = useRef(false)
  const touch = useRef<SheetTouch>(null)
  const recovering = useRef<SnapRecovery>(null)
  const recoveryFrame = useRef(0)
  const wasMounted = useRef(false)
  const wasLocked = useRef(locked)
  const finishExit = useEffectEvent(() => onExitComplete?.())

  if (open && immediate) setImmediate(false)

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
    const active = sheet.current?.ownerDocument.activeElement
    const dialog = active?.closest<HTMLElement>('[role="dialog"]')
    if (dialog && sheet.current?.contains(dialog) && active?.matches(":focus-visible")) {
      // 본문의 포커스 스크롤이 시트의 퇴장 스크롤을 중단하지 않도록 한다.
      dialog.focus({ preventScroll: true })
    }
  }, [open])

  useLayoutEffect(() => {
    const changed = wasLocked.current !== locked
    wasLocked.current = locked
    if (!changed || !open || touch.current) return

    const marker = sheet.current?.hasAttribute("data-expanded") ? expandedAnchor.current : anchor.current
    if (marker && !atSnap(marker)) marker.scrollIntoView(initialScroll)
  }, [locked, open])

  const restoreSnap = useCallback(() => {
    const recovery = recovering.current
    if (!recovery || recovery.requested) return
    recovery.requested = true
    recovery.marker.scrollIntoView(initialScroll)
  }, [])

  const bindOverlay = useCallback((element: HTMLDivElement | null) => {
    if (!element) return

    const settleRecovery = (event: Event) => {
      const recovery = recovering.current
      if (!recovery) return
      if (event.target instanceof Node && sheet.current?.contains(event.target)) return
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
    if (!open || locked) return
    setImmediate(true)
    requestOpen?.(false)
  }

  function dismissOutside(event: MouseEvent<HTMLDivElement>) {
    if (closePolicy === "allowed" && event.target === backdrop.current) dismiss()
  }

  function changeOpen(next: boolean) {
    if (!next) {
      if (locked || recovering.current) return
      if (touch.current) {
        touch.current.closeRequested = true
        return
      }
      const top = sheet.current?.getBoundingClientRect().top
      if (top !== undefined && top >= window.innerHeight) setImmediate(true)
    }
    requestOpen?.(next)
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
    if (current.closeRequested) changeOpen(false)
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
    if (!(target instanceof Node) || !open || sheet.current?.contains(target)) return
    if (recovering.current) {
      restoreSnap()
      return
    }
    if (entered.current || touch.current || !anchor.current) return
    if (!event.currentTarget.hasAttribute("data-entering")) return
    entered.current = true
    anchor.current.scrollIntoView(initialScroll)
  }

  if (!open && immediate) return null

  return (
    <InstantDismissContext value={dismiss}>
      <SheetOverlay ref={bindOverlay} className={className} style={overlayStyle} snapPoints={initialSnap} isOpen={open}
        onOpenChange={changeOpen} onClick={dismissOutside} onScrollCapture={settleOpening}
        preventDismissal={locked} shouldCloseOnInteractOutside={() => false}>
        <SheetBackdrop ref={backdrop} className="aria-mobile-sheet-backdrop" data-react-aria-top-layer="" aria-hidden="true" />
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
