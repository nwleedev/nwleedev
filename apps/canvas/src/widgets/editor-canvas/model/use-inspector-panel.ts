import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react"

export function useInspectorPanel(mobile: boolean, canvasArea: RefObject<HTMLDivElement | null>) {
  const [sheet, setSheet] = useState<"closed" | "resting" | "expanded">("closed")
  const mobileOpen = sheet !== "closed"
  const [desktopOpen, setDesktopOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const compactTrigger = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const restoreTrigger = useRef(false)

  useLayoutEffect(() => {
    if (!mobile) return
    if (mobileOpen) {
      closeButton.current?.focus({ preventScroll: true })
      return
    }
    if (restoreTrigger.current) {
      restoreTrigger.current = false
      trigger.current?.focus({ preventScroll: true })
    }
  }, [mobile, mobileOpen])

  function close() {
    if (mobile) {
      restoreTrigger.current = true
      setSheet("closed")
      return
    }
    const focused = trigger.current ?? compactTrigger.current ?? canvasArea.current
    const pageZoomed = (window.visualViewport?.scale ?? 1) > 1
    focused?.focus({ preventScroll: !pageZoomed })
    setDesktopOpen(false)
  }

  function closeForEmptySelection() {
    restoreTrigger.current = false
    setSheet("closed")
    setDesktopOpen(false)
  }

  const openOnDesktop = useCallback(() => {
    if (!mobile) setDesktopOpen(true)
  }, [mobile])

  return {
    open: mobile ? mobileOpen : desktopOpen,
    openOnDesktop,
    expanded: mobile && (sheet === "expanded"),
    setExpanded: (expanded: boolean) => setSheet(expanded ? "expanded" : "resting"),
    openPanel: mobile ? () => setSheet("resting") : openOnDesktop,
    closeForEmptySelection,
    trigger,
    compactTrigger,
    closeButton,
    close,
  }
}
