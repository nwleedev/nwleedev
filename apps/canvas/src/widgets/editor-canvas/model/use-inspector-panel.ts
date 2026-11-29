import { useCallback, useLayoutEffect, useRef, useState } from "react"

export function useInspectorPanel(mobile: boolean) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [desktopOpen, setDesktopOpen] = useState(false)
  const workspace = useRef<HTMLDivElement>(null)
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
    workspace.current?.querySelector<HTMLElement>(".editor-stage")?.focus({ preventScroll: true })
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
    mobileOpen: mobile && mobileOpen,
    openOnDesktop,
    openOnMobile: () => setMobileOpen(true),
    closeForEmptySelection,
    workspace,
    trigger,
    closeButton,
    close,
  }
}
