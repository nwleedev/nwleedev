import { createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState, type MouseEvent, type ReactNode, type UIEvent } from "react"
import { usePreventScroll } from "react-aria/usePreventScroll"
import { Sheet, SheetBackdrop, SheetOverlay } from "react-aria-components/Sheet"

import { revealControl } from "@/shared/input"
import type { Subscription } from "@/shared/observe"

import { observeSheetDragViewport } from "./sheet-drag-viewport"
import "./aria-mobile-sheet.css"

const initialSnap = ["var(--sheet-resting-height)"]
const initialScroll = { behavior: "instant", block: "start", inline: "nearest", container: "nearest" } as const
const overlayStyle = { pointerEvents: "none" } as const
const InstantDismissContext = createContext<(() => void) | undefined>(undefined)

type AriaMobileSheetProps = {
  className: string
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  onExitComplete?: () => void
  children: ReactNode
}

export function useAriaMobileSheetDismiss() {
  return useContext(InstantDismissContext)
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
  const entered = useRef(false)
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

  const bindOverlay = useCallback((element: HTMLDivElement | null) => {
    if (!element) return
    entered.current = false
    setMounted(true)
    return () => setMounted(false)
  }, [])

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

  function settleOpening(event: UIEvent<HTMLDivElement>) {
    const target = event.target
    if (entered.current || !isOpen || !(target instanceof Node)) return
    if (!anchor.current || sheet.current?.contains(target)) return
    entered.current = true
    anchor.current.scrollIntoView(initialScroll)
  }

  if (!isOpen && immediate) return null

  return (
    <InstantDismissContext value={dismiss}>
      <SheetOverlay ref={bindOverlay} className={className} style={overlayStyle} snapPoints={initialSnap} isOpen={isOpen}
        onOpenChange={onOpenChange} onClick={dismissOutside} onScrollCapture={settleOpening}
        shouldCloseOnInteractOutside={() => false}>
        <SheetBackdrop className="aria-mobile-sheet-backdrop" data-react-aria-top-layer="" aria-hidden="true" />
        <Sheet ref={bindSheet} className="aria-mobile-sheet" overscrollPadding>
          <span ref={anchor} className="aria-mobile-sheet-anchor" aria-hidden="true" />
          <span className="aria-mobile-sheet-grip mobile-sheet-grip" aria-hidden="true" />
          {children}
        </Sheet>
      </SheetOverlay>
    </InstantDismissContext>
  )
}
