type FocusBoundsHandler = (area: DOMRectReadOnly, control: DOMRectReadOnly) => void

export function observeKeyboardFocusBounds(root: HTMLElement, selector: string, onBounds: FocusBoundsHandler) {
  let pending: IntersectionObserver | undefined

  function disconnect() {
    pending?.disconnect()
    pending = undefined
  }

  function focus(event: FocusEvent) {
    disconnect()
    const target = event.target
    if (!(target instanceof HTMLElement) || !target.matches(selector) || !target.matches(":focus-visible")) return

    const observer = new IntersectionObserver(([entry]) => {
      if (pending !== observer) return
      disconnect()
      if (entry?.rootBounds && target.matches(":focus-visible")) onBounds(entry.rootBounds, entry.boundingClientRect)
    }, { root })
    pending = observer
    observer.observe(target)
  }

  root.addEventListener("focusin", focus)
  root.addEventListener("focusout", disconnect)
  return () => {
    disconnect()
    root.removeEventListener("focusin", focus)
    root.removeEventListener("focusout", disconnect)
  }
}

export function revealControl(body: HTMLElement, area: DOMRectReadOnly, control: DOMRectReadOnly) {
  const top = control.top - area.top
  const bottom = control.bottom - area.bottom
  const shift = top < 0 || control.height > area.height ? top : Math.max(0, bottom)
  if (!shift) return false
  body.scrollBy(0, shift)
  return true
}

export function revealActiveControl(body: HTMLElement, root: HTMLElement, selector?: string) {
  const { ownerDocument } = root
  const active = ownerDocument.activeElement
  if (!active || active === body || !root.contains(active)) return
  const control = (selector && active.closest(selector)) || active
  const observer = new IntersectionObserver(([entry]) => {
    observer.disconnect()
    if (entry?.rootBounds && ownerDocument.activeElement === active) {
      revealControl(body, entry.rootBounds, entry.boundingClientRect)
    }
  }, { root })
  observer.observe(control)
  return () => observer.disconnect()
}

export function observeViewportFocus(surface: HTMLElement, reveal: () => (() => void) | undefined) {
  const viewport = window.visualViewport
  if (!viewport) return

  let height = viewport.height
  let frame = 0
  let stopRevealing: (() => void) | undefined
  function scheduleReveal() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      stopRevealing?.()
      stopRevealing = reveal()
    })
  }

  const size = new ResizeObserver(scheduleReveal)
  const onResize = () => {
    const nextHeight = viewport.height
    if (nextHeight < height) {
      size.observe(surface)
      scheduleReveal()
    } else if (nextHeight > height) {
      size.disconnect()
    }
    height = nextHeight
  }

  viewport.addEventListener("resize", onResize, { passive: true })
  return () => {
    size.disconnect()
    viewport.removeEventListener("resize", onResize)
    cancelAnimationFrame(frame)
    stopRevealing?.()
  }
}
