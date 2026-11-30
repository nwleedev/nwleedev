import { useLayoutEffect, useState, type RefObject } from "react"

const toastClearanceInRem = 7.25

export function useToastRail(sheetRef: RefObject<HTMLElement | null>, open: boolean) {
  const [useRail, setUseRail] = useState(false)

  useLayoutEffect(() => {
    const sheet = sheetRef.current
    if (!open || !sheet) return

    const align = () => {
      const root = getComputedStyle(document.documentElement)
      const clearance = Number.parseFloat(root.fontSize) * toastClearanceInRem
      setUseRail(sheet.getBoundingClientRect().top < clearance)
    }

    align()
    const observer = new ResizeObserver(align)
    observer.observe(sheet)
    window.addEventListener("resize", align)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", align)
    }
  }, [open, sheetRef])

  return open && useRail
}
