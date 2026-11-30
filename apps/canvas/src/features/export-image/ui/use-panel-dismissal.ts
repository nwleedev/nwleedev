import { useCallback, useEffect, useRef, useState } from "react"

const reducedMotion = "(prefers-reduced-motion: reduce)"

export function usePanelDismissal(close: () => void) {
  const [open, setOpen] = useState(true)
  const closing = useRef(false)

  const finishClose = useCallback(() => {
    if (!closing.current) return
    closing.current = false
    close()
  }, [close])

  const overlayRef = useCallback((overlay: HTMLDivElement | null) => {
    if (!overlay) finishClose()
  }, [finishClose])

  useEffect(() => {
    const preference = window.matchMedia(reducedMotion)

    function onMotionChange(event: MediaQueryListEvent) {
      if (event.matches) finishClose()
    }

    preference.addEventListener("change", onMotionChange)
    return () => preference.removeEventListener("change", onMotionChange)
  }, [finishClose])

  function onOpenChange(nextOpen: boolean) {
    if (nextOpen) return
    closing.current = true
    setOpen(false)
  }

  return { open, overlayRef, onOpenChange }
}
