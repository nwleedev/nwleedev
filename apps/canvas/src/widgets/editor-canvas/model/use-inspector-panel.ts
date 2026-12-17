import { useCallback, useRef, useState, type RefObject } from "react"

export function useInspectorPanel(mobile: boolean, canvasArea: RefObject<HTMLDivElement | null>) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const compactTrigger = useRef<HTMLButtonElement>(null)

  const restoreFocus = useCallback(() => {
    const focused = trigger.current ?? compactTrigger.current ?? canvasArea.current
    const pageZoomed = (window.visualViewport?.scale ?? 1) > 1
    focused?.focus({ preventScroll: !pageZoomed })
  }, [canvasArea])

  const openPanel = useCallback(() => {
    setOpen(true)
  }, [])

  const close = useCallback(() => {
    if (!mobile) restoreFocus()
    setOpen(false)
  }, [mobile, restoreFocus])

  const toggle = useCallback(() => {
    setOpen((current) => {
      if (current && !mobile) restoreFocus()
      return !current
    })
  }, [mobile, restoreFocus])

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
    toggle,
    closeForEmptySelection,
    restoreFocus,
    trigger,
    compactTrigger,
    close,
  }
}
