import { useCallback, useRef, useState, type RefObject } from "react"

export function useInspectorPanel(mobile: boolean, canvasArea: RefObject<HTMLDivElement | null>) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const compactTrigger = useRef<HTMLButtonElement>(null)

  function openPanel() {
    setOpen(true)
  }

  function close() {
    if (!mobile) {
      const focused = trigger.current ?? compactTrigger.current ?? canvasArea.current
      const pageZoomed = (window.visualViewport?.scale ?? 1) > 1
      focused?.focus({ preventScroll: !pageZoomed })
    }
    setOpen(false)
  }

  const closeForEmptySelection = useCallback(() => {
    setOpen(false)
  }, [])

  const openOnDesktop = useCallback(() => {
    if (!mobile) setOpen(true)
  }, [mobile])

  return {
    open,
    openOnDesktop,
    openPanel,
    closeForEmptySelection,
    trigger,
    compactTrigger,
    close,
  }
}
