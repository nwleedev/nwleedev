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
