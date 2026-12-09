import { useCallback, useRef, type RefObject } from "react"

const targets = {
  viewport: ".export-preview-navigation[tabindex], .export-preview-viewport[tabindex]",
  zoom: 'input[type="range"]',
  retry: ".preview-retry",
}

export type PreviewFocus = keyof typeof targets | "reset"

function focusedControl(preview: HTMLElement, reset: HTMLButtonElement | null): PreviewFocus | null {
  const active = preview.ownerDocument.activeElement
  if (!active || !preview.contains(active)) return null
  if (active === reset) return "reset"
  if (active.matches(targets.zoom)) return "zoom"
  if (active.matches(targets.retry)) return "retry"
  return "viewport"
}

export function usePreviewFocus(focus: RefObject<PreviewFocus | null> | undefined) {
  const resetButton = useRef<HTMLButtonElement>(null)
  const bindPreview = useCallback((preview: HTMLDivElement | null) => {
    if (!focus || !preview) return
    const previous = focus.current
    focus.current = null
    if (previous) {
      const target = previous === "reset" ? resetButton.current : preview.querySelector<HTMLElement>(targets[previous])
      const control = target ?? preview.querySelector<HTMLElement>(targets.viewport)
      control?.focus({ preventScroll: true })
    }
    return () => {
      focus.current = focusedControl(preview, resetButton.current)
    }
  }, [focus])
  return { bindPreview, resetButton }
}
