import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react"

export function useInspectorPanel(mobile: boolean, canvasArea: RefObject<HTMLDivElement | null>) {
  const [panel, setPanel] = useState<"closed" | "resting" | "expanded">("closed")
  const open = panel !== "closed"
  const trigger = useRef<HTMLButtonElement>(null)
  const compactTrigger = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const focusCloseOnOpen = useRef(false)
  const restoreTrigger = useRef(false)

  useLayoutEffect(() => {
    if (open && focusCloseOnOpen.current) {
      focusCloseOnOpen.current = false
      closeButton.current?.focus({ preventScroll: true })
    }
    if (!open && restoreTrigger.current) {
      restoreTrigger.current = false
      trigger.current?.focus({ preventScroll: true })
    }
  }, [open])

  function openPanel() {
    focusCloseOnOpen.current = mobile
    setPanel("resting")
  }

  function close() {
    if (mobile) {
      restoreTrigger.current = true
    } else {
      const focused = trigger.current ?? compactTrigger.current ?? canvasArea.current
      const pageZoomed = (window.visualViewport?.scale ?? 1) > 1
      focused?.focus({ preventScroll: !pageZoomed })
    }
    setPanel("closed")
  }

  const closeForEmptySelection = useCallback(() => {
    restoreTrigger.current = false
    focusCloseOnOpen.current = false
    setPanel("closed")
  }, [])

  const openOnDesktop = useCallback(() => {
    if (!mobile) setPanel((current) => current === "closed" ? "resting" : current)
  }, [mobile])

  return {
    open,
    openOnDesktop,
    expanded: mobile && (panel === "expanded"),
    setExpanded: (expanded: boolean) => setPanel(expanded ? "expanded" : "resting"),
    openPanel,
    closeForEmptySelection,
    trigger,
    compactTrigger,
    closeButton,
    close,
  }
}
