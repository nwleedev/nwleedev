import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react"

export function useInspectorPanel(mobile: boolean, canvasArea: RefObject<HTMLDivElement | null>) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [desktopOpen, setDesktopOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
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
      setMobileOpen(false)
      return
    }
    const focused = trigger.current ?? canvasArea.current
    focused?.focus({ preventScroll: true })
    setDesktopOpen(false)
  }

  function closeForEmptySelection() {
    restoreTrigger.current = false
    setMobileOpen(false)
    setDesktopOpen(false)
  }

  const openOnDesktop = useCallback(() => {
    if (!mobile) setDesktopOpen(true)
  }, [mobile])

  return {
    open: mobile ? mobileOpen : desktopOpen,
    openOnDesktop,
    openPanel: mobile ? () => setMobileOpen(true) : openOnDesktop,
    closeForEmptySelection,
    trigger,
    closeButton,
    close,
  }
}
