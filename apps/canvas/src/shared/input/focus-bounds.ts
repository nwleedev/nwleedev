import type { Subscription } from "@/shared/observe"

type FocusBoundsHandler = (area: DOMRectReadOnly, control: DOMRectReadOnly) => void

export function observeKeyboardFocusBounds(root: HTMLElement, selector: string, onBounds: FocusBoundsHandler): Subscription {
  let pending: IntersectionObserver | undefined

  function disconnect() {
    pending?.disconnect()
    pending?.takeRecords()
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
  return {
    unsubscribe() {
      disconnect()
      root.removeEventListener("focusin", focus)
      root.removeEventListener("focusout", disconnect)
    },
  }
}

export function revealControl(body: HTMLElement, area: DOMRectReadOnly, control: DOMRectReadOnly) {
  const top = control.top - area.top
  const bottom = control.bottom - area.bottom
  const shift = top < 0 || control.height > area.height ? top : Math.max(0, bottom)
  if (!shift) return false
  body.scrollBy(0, shift < 0 ? Math.floor(shift) : Math.ceil(shift))
  return true
}

export function revealActiveControl(body: HTMLElement, root: HTMLElement, selector?: string): Subscription | undefined {
  const { ownerDocument } = root
  const active = ownerDocument.activeElement
  if (!active || active === body || !root.contains(active)) return
  const control = (selector && active.closest(selector)) || active
  let subscribed = true
  const observer = new IntersectionObserver(([entry]) => {
    if (!subscribed) return
    unsubscribe()
    if (entry?.rootBounds && ownerDocument.activeElement === active) {
      revealControl(body, entry.rootBounds, entry.boundingClientRect)
    }
  }, { root })
  observer.observe(control)

  function unsubscribe() {
    if (!subscribed) return
    subscribed = false
    observer.disconnect()
    observer.takeRecords()
  }

  return { unsubscribe }
}
