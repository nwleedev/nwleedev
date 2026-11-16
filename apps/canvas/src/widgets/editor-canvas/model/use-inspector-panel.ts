import { useLayoutEffect, useRef, useState } from "react"

export function useInspectorPanel(mobile: boolean) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [desktopOpen, setDesktopOpen] = useState(false)
  const workspace = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const restoreTrigger = useRef(false)

  useLayoutEffect(() => {
    if (!mobile) return
    if (mobileOpen) {
      closeButton.current?.focus()
      return
    }
    if (restoreTrigger.current) {
      restoreTrigger.current = false
      trigger.current?.focus()
    }
  }, [mobile, mobileOpen])

  function close() {
    if (mobile) {
      restoreTrigger.current = true
      setMobileOpen(false)
      return
    }
    workspace.current?.querySelector<HTMLElement>(".editor-stage")?.focus()
    setDesktopOpen(false)
  }

  return {
    open: mobile ? mobileOpen : desktopOpen,
    mobileOpen: mobile && mobileOpen,
    revealOnDesktop: () => { if (!mobile) setDesktopOpen(true) },
    openOnMobile: () => setMobileOpen(true),
    workspace,
    trigger,
    panel,
    closeButton,
    close,
  }
}
