import { useContext } from "react"
import { OverlayTriggerStateContext } from "react-aria-components/Dialog"
import { Sheet, SheetBackdrop, SheetOverlay, type SheetOverlayProps, type SheetProps } from "react-aria-components/Sheet"

import { revealControl } from "@/shared/input"

import "./mobile-sheet.css"

type MobileSheetProps = Pick<SheetOverlayProps,
  "snapPoints" | "isOpen" | "onOpenChange" | "preventDismissal" | "shouldCloseOnInteractOutside"> & {
  className: string
  children: SheetProps["children"]
}

function observeSheetFocus(sheet: HTMLDivElement | null) {
  const viewport = window.visualViewport
  if (!sheet || !viewport) return

  const initialHeight = viewport.height
  let frame = 0

  const reveal = () => {
    frame = 0
    const active = sheet.ownerDocument.activeElement
    if (!(active instanceof HTMLElement) || !sheet.contains(active)) return
    if (viewport.height >= initialHeight && viewport.height >= window.innerHeight) return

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
  return () => {
    cancelAnimationFrame(frame)
    sheet.removeEventListener("focusin", scheduleReveal)
    viewport.removeEventListener("resize", scheduleReveal)
  }
}

export function MobileSheet({
  className, children, snapPoints, isOpen, onOpenChange, preventDismissal, shouldCloseOnInteractOutside,
}: MobileSheetProps) {
  const trigger = useContext(OverlayTriggerStateContext)
  if (!(isOpen ?? trigger?.isOpen)) return null

  return (
    <SheetOverlay className={className} snapPoints={snapPoints} isOpen={isOpen} onOpenChange={onOpenChange}
      preventDismissal={preventDismissal} shouldCloseOnInteractOutside={shouldCloseOnInteractOutside}>
      <SheetBackdrop className="mobile-sheet-backdrop" />
      <Sheet ref={observeSheetFocus} className="mobile-sheet">
        {(state) => <>
          <span className="mobile-sheet-grip" aria-hidden="true" />
          {typeof children === "function" ? children(state) : children}
        </>}
      </Sheet>
    </SheetOverlay>
  )
}
