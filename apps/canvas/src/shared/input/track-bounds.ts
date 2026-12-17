import type { Subscription } from "@/shared/observe"

const placementAttributes = ["style", "class", "hidden", "data-open", "data-expanded", "data-entering", "data-exiting"]

function watchBounds(
  element: Element,
  onBounds: (rect: DOMRect) => void,
  container?: HTMLElement,
): Subscription {
  let subscribed = true
  let lastEvent: Event | undefined
  const intersection = new IntersectionObserver(([entry]) => {
    if (subscribed && entry) onBounds(DOMRect.fromRect(entry.boundingClientRect))
  })
  const refresh = (event?: Event) => {
    if (!subscribed) return
    if (event && event === lastEvent) return
    lastEvent = event
    intersection.unobserve(element)
    intersection.observe(element)
  }
  const resize = new ResizeObserver(() => refresh())
  const placement = new MutationObserver(() => refresh())
  const events = new AbortController()
  const options = { passive: true, signal: events.signal }

  intersection.observe(element)
  resize.observe(element, { box: "border-box" })
  if (container && container !== element) resize.observe(container)
  for (let current: Element | null = element; current; current = current.parentElement) {
    placement.observe(current, { attributeFilter: placementAttributes })
  }
  element.addEventListener("transitionend", refresh, options)
  element.addEventListener("animationend", refresh, options)
  if (container && container !== element) {
    container.addEventListener("transitionend", refresh, options)
    container.addEventListener("animationend", refresh, options)
  }
  window.addEventListener("transitionend", refresh, options)
  window.addEventListener("animationend", refresh, options)
  window.addEventListener("scroll", refresh, { ...options, capture: true })
  window.addEventListener("resize", refresh, options)
  window.visualViewport?.addEventListener("scroll", refresh, options)
  window.visualViewport?.addEventListener("resize", refresh, options)

  return {
    unsubscribe() {
      if (!subscribed) return
      subscribed = false
      events.abort()
      intersection.disconnect()
      resize.disconnect()
      placement.disconnect()
    },
  }
}

function readFallbackBounds(surface: HTMLElement): DOMRect {
  let x = 0
  let y = 0
  let fixed = false
  for (
    let current: HTMLElement | null = surface;
    current;
    current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null
  ) {
    if (getComputedStyle(current).position === "fixed") fixed = true
    x += current.offsetLeft
    y += current.offsetTop
    if (current !== surface) {
      x += current.clientLeft
      y += current.clientTop
    }
  }
  if (!fixed) {
    x -= window.scrollX
    y -= window.scrollY
  }
  if (getComputedStyle(surface).position !== "fixed") {
    for (
      let ancestor = surface.parentElement;
      ancestor && ancestor !== document.body && ancestor !== document.documentElement;
      ancestor = ancestor.parentElement
    ) {
      x -= ancestor.scrollLeft
      y -= ancestor.scrollTop
      if (getComputedStyle(ancestor).position === "fixed") break
    }
  }
  return new DOMRect(x, y, surface.offsetWidth, surface.offsetHeight)
}

export function observeElementBounds(
  element: Element,
  onBounds: (rect: DOMRect) => void,
): Subscription {
  return watchBounds(element, onBounds)
}

export function trackBounds(
  surface: HTMLElement,
  animatedContainer?: HTMLElement,
): Subscription & { read: () => DOMRect } {
  let bounds: DOMRect | undefined
  const subscription = watchBounds(surface, (rect) => { bounds = rect }, animatedContainer)

  return {
    read() {
      return bounds ?? readFallbackBounds(surface)
    },
    unsubscribe: subscription.unsubscribe,
  }
}
