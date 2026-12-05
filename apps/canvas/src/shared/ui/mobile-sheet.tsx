import type { ReactNode } from "react"
import { Sheet, SheetBackdrop, SheetOverlay, type SheetOverlayProps } from "react-aria-components/Sheet"

import "./mobile-sheet.css"

type MobileSheetProps = Pick<SheetOverlayProps, "snapPoints" | "isOpen" | "onOpenChange" | "preventDismissal"> & {
  className: string
  children: ReactNode
}

function observeSheetFocus(sheet: HTMLDivElement | null) {
  const viewport = window.visualViewport
  if (!sheet || !viewport) return

  const reveal = () => {
    if (sheet.hasAttribute("data-exiting")) return
    const active = sheet.ownerDocument.activeElement
    if (!(active instanceof HTMLElement) || !sheet.contains(active)) return
    const bottom = viewport.offsetTop + viewport.height
    if (bottom >= window.innerHeight) return

    const bounds = active.getBoundingClientRect()
    if (bounds.bottom > bottom || bounds.top < viewport.offsetTop) {
      active.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" })
    }
  }

  sheet.addEventListener("focusin", reveal)
  viewport.addEventListener("resize", reveal)
  return () => {
    sheet.removeEventListener("focusin", reveal)
    viewport.removeEventListener("resize", reveal)
  }
}

export function MobileSheet({ className, children, snapPoints, isOpen, onOpenChange, preventDismissal }: MobileSheetProps) {
  return (
    <SheetOverlay className={className} snapPoints={snapPoints} isOpen={isOpen} onOpenChange={onOpenChange}
      preventDismissal={preventDismissal} shouldCloseOnInteractOutside={() => false}>
      <SheetBackdrop className="mobile-sheet-backdrop" />
      <Sheet ref={observeSheetFocus} className="mobile-sheet">
        <span className="mobile-sheet-grip" aria-hidden="true" />
        {children}
      </Sheet>
    </SheetOverlay>
  )
}
