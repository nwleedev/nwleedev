import { createContext, useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { OverlayTriggerStateContext } from "react-aria-components/Dialog"
import { Modal, ModalOverlay } from "react-aria-components/Modal"
import { revealControl } from "@/shared/input"
import type { Subscription } from "@/shared/observe"

import { observeSheetSnap } from "./sheet-snap"
import { observeSheetViewportRef } from "./sheet-viewport"
import "./mobile-sheet.css"

function observeSheetFocus(sheet: HTMLDivElement | null): Subscription | undefined {
  const viewport = window.visualViewport
  if (!sheet || !viewport) return

  const initialHeight = viewport.height
  let frame = 0

  const reveal = () => {
    frame = 0
    const active = sheet.ownerDocument.activeElement
    if (!(active instanceof HTMLElement) || !sheet.contains(active)) return
    const keyboardOccludes = viewport.height < initialHeight || viewport.height < window.innerHeight
    if (!keyboardOccludes && !active.matches(":focus-visible:is(input, textarea, [contenteditable=true])")) return

    const bounds = active.getBoundingClientRect()
    const visibleBottom = viewport.offsetTop + viewport.height
    for (let body = active.parentElement; body && body !== sheet; body = body.parentElement) {
      if (body.scrollHeight <= body.clientHeight) continue
      if (!["auto", "scroll", "hidden"].includes(getComputedStyle(body).overflowY)) continue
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

type ClosePolicy = "allowed" | "outside-blocked" | "locked"

type MobileSheetProps = {
  className: string
  children: ReactNode
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
  closePolicy?: ClosePolicy
  onExitComplete?: () => void
}

const MobileSheetExpansionContext = createContext(false)

export function useMobileSheetExpansion() {
  return useContext(MobileSheetExpansionContext)
}

function joinClassNames(base: string, className: string) {
  return [base, className].filter(Boolean).join(" ")
}

export function MobileSheet({
  className,
  children,
  isOpen,
  onOpenChange,
  closePolicy = "allowed",
  onExitComplete,
}: MobileSheetProps) {
  const trigger = useContext(OverlayTriggerStateContext)
  const requestedOpen = isOpen ?? trigger?.isOpen ?? false
  const [previousRequestedOpen, setPreviousRequestedOpen] = useState(requestedOpen)
  const [isExiting, setIsExiting] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const present = requestedOpen || isExiting
  const modalRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const restingRef = useRef<HTMLDivElement>(null)
  const expandedRef = useRef(false)
  const closedBySnap = useRef(false)
  const wasPresent = useRef(present)

  if (requestedOpen !== previousRequestedOpen) {
    setPreviousRequestedOpen(requestedOpen)
    setIsExiting(!requestedOpen)
  }

  const bindModal = useCallback((element: HTMLDivElement | null) => {
    modalRef.current = element
    return observeSheetViewportRef(element)
  }, [])
  const bindSurface = useCallback((element: HTMLDivElement | null) => {
    surfaceRef.current = element
    return observeSheetFocus(element)?.unsubscribe
  }, [])

  function changeOpen(nextOpen: boolean) {
    if (nextOpen) {
      if (isOpen !== undefined) onOpenChange?.(true)
      else trigger?.setOpen(true)
      return
    }

    if (!requestedOpen || closePolicy === "locked") return
    if (isOpen !== undefined) onOpenChange?.(false)
    else trigger?.setOpen(false)
  }

  const settled = useEffectEvent((snap: "resting" | "expanded" | "closed") => {
    if (snap === "closed") {
      closedBySnap.current = true
      changeOpen(false)
      return
    }
    const fullyVisible = snap === "expanded"
    expandedRef.current = fullyVisible
    setExpanded(fullyVisible)
  })

  const locked = closePolicy === "locked"
  useLayoutEffect(() => {
    if (!requestedOpen || !stageRef.current || !restingRef.current) return
    const snap = expandedRef.current ? "expanded" : "resting"
    return observeSheetSnap(stageRef.current, restingRef.current, snap, (next) => settled(next)).unsubscribe
  }, [locked, requestedOpen])

  useLayoutEffect(() => {
    if (requestedOpen) {
      closedBySnap.current = false
      return
    }
    if (!isExiting) return

    let active = true
    const modal = modalRef.current
    const backdrop = backdropRef.current
    const surface = surfaceRef.current
    const motionPreference = modal?.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)")
    const modalStyle = modal && getComputedStyle(modal)
    const skipMotion = motionPreference?.matches || closedBySnap.current
    const duration = skipMotion ? 0 : Number.parseFloat(modalStyle?.getPropertyValue("--sheet-motion-duration") ?? "") || 0
    const viewport = modal?.ownerDocument.defaultView?.visualViewport
    const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight
    const transform = modalStyle?.transform ?? "none"
    const currentY = transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42
    const distance = Math.max(0, visibleBottom - (surface?.getBoundingClientRect().top ?? visibleBottom))
    const modalAnimation = modal?.animate([
      { transform: `translateY(${currentY}px)` },
      { transform: `translateY(${currentY + distance}px)` },
    ], {
      duration, easing: "cubic-bezier(0.2, 0.75, 0.25, 1)", fill: "forwards",
    })
    const opacity = backdrop ? getComputedStyle(backdrop).opacity : "0"
    const backdropAnimation = backdrop?.animate([{ opacity }, { opacity: 0 }], {
      duration, easing: "linear", fill: "forwards",
    })
    const animations = [modalAnimation, backdropAnimation].filter((animation): animation is Animation => Boolean(animation))
    const finishReducedMotion = () => {
      if (!motionPreference?.matches) return
      for (const animation of animations) animation.finish()
    }
    motionPreference?.addEventListener("change", finishReducedMotion)

    void Promise.all(animations.map((animation) => animation.finished.then(() => undefined, () => undefined)))
      .then(() => {
        if (!active) return
        expandedRef.current = false
        setExpanded(false)
        setIsExiting(false)
      })

    return () => {
      active = false
      motionPreference?.removeEventListener("change", finishReducedMotion)
      for (const animation of animations) animation.cancel()
    }
  }, [isExiting, requestedOpen])

  const reportExit = useEffectEvent(() => onExitComplete?.())
  useEffect(() => {
    if (present) {
      wasPresent.current = true
      return
    }
    if (!wasPresent.current) return

    wasPresent.current = false
    const frame = requestAnimationFrame(() => reportExit())
    return () => cancelAnimationFrame(frame)
  }, [present])

  if (!present) return null

  const dismissable = closePolicy === "allowed"
  return (
    <MobileSheetExpansionContext.Provider value={expanded}>
      <ModalOverlay className={joinClassNames("mobile-sheet-overlay", className)}
        isOpen={present} onOpenChange={changeOpen} isDismissable={dismissable}
        isKeyboardDismissDisabled={closePolicy === "locked"} data-expanded={expanded || undefined}>
        <div ref={backdropRef} className="mobile-sheet-backdrop" aria-hidden="true" />
        <div ref={bindModal} className="mobile-sheet-viewport"
          data-expanded={expanded || undefined}>
          <div ref={stageRef} className="mobile-sheet-stage"
            data-expanded={expanded || undefined} data-locked={locked || undefined}>
            <div className="mobile-sheet-spacer" aria-hidden="true" />
            <div ref={restingRef} className="mobile-sheet-resting-marker" aria-hidden="true" />
            <Modal ref={bindSurface} className="mobile-sheet-surface">
              <span className="mobile-sheet-grip" aria-hidden="true" />
              {children}
            </Modal>
          </div>
        </div>
      </ModalOverlay>
    </MobileSheetExpansionContext.Provider>
  )
}
