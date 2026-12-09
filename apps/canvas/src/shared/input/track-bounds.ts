import type { Subscription } from "@/shared/observe"

const placementAttributes = ["style", "class", "hidden", "data-expanded", "data-entering", "data-exiting"]

export function trackBounds(
  surface: HTMLElement,
  animatedContainer?: HTMLElement,
): Subscription & { read: () => DOMRect } {
  let bounds: DOMRect | undefined
  const invalidate = () => { bounds = undefined }
  const resize = new ResizeObserver((entries) => {
    const cached = bounds
    if (!cached) return
    const changed = entries.some(({ target, borderBoxSize: [size] }) => {
      if (target !== surface || !size) return true
      return cached.width !== size.inlineSize || cached.height !== size.blockSize
    })
    if (changed) invalidate()
  })
  const placement = new MutationObserver(invalidate)
  const events = new AbortController()
  const options = { passive: true, signal: events.signal }
  let animations = animatedContainer?.getAnimations() ?? []

  resize.observe(surface, { box: "border-box" })
  if (animatedContainer) resize.observe(animatedContainer)
  for (let element: HTMLElement | null = surface; element; element = element.parentElement) {
    placement.observe(element, { attributeFilter: placementAttributes })
  }
  animatedContainer?.addEventListener("transitionrun", (event) => {
    if (event.target === animatedContainer) animations = animatedContainer.getAnimations()
  }, options)
  window.addEventListener("scroll", invalidate, { ...options, capture: true })
  window.addEventListener("resize", invalidate, options)
  window.visualViewport?.addEventListener("scroll", invalidate, options)
  window.visualViewport?.addEventListener("resize", invalidate, options)

  return {
    read() {
      const moved = placement.takeRecords().length > 0
      if (!bounds || moved || animations.length) {
        bounds = surface.getBoundingClientRect()
        animations = animations.filter((animation) => animation.pending || animation.playState === "running")
      }
      return bounds
    },
    unsubscribe() {
      if (events.signal.aborted) return
      events.abort()
      resize.disconnect()
      placement.disconnect()
    },
  }
}
