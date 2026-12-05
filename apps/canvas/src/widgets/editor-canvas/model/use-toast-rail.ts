import { useLayoutEffect, type RefObject } from "react"

import { observeSize } from "@/shared/observe"

const toastClearanceInRem = 7.25

export function useToastRail(sheetRef: RefObject<HTMLElement | null>, headerRef: RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    const sheet = sheetRef.current
    const header = headerRef.current
    if (!open || !sheet || !header) return

    const viewport = window.visualViewport
    const rootStyle = getComputedStyle(document.documentElement)
    let sheetHeight: number | undefined
    let viewportBottom = 0

    const align = () => {
      if (sheetHeight === undefined) return
      const clearance = Number.parseFloat(rootStyle.fontSize) * toastClearanceInRem
      header.toggleAttribute("data-toast-rail", viewportBottom - sheetHeight < clearance)
    }

    const updateViewport = () => {
      const layoutBottom = window.innerHeight
      viewportBottom = viewport ? Math.min(layoutBottom, viewport.offsetTop + viewport.height) : layoutBottom
      align()
    }

    updateViewport()
    const { unsubscribe } = observeSize(sheet, (entry) => {
      sheetHeight = entry.borderBoxSize[0].blockSize
      align()
    }, "border-box")
    window.addEventListener("resize", updateViewport)
    viewport?.addEventListener("resize", updateViewport)
    viewport?.addEventListener("scroll", updateViewport)
    return () => {
      unsubscribe()
      window.removeEventListener("resize", updateViewport)
      viewport?.removeEventListener("resize", updateViewport)
      viewport?.removeEventListener("scroll", updateViewport)
      header.removeAttribute("data-toast-rail")
    }
  }, [open, sheetRef, headerRef])
}
