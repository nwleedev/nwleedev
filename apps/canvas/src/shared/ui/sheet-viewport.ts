import type { Subscription } from "@/shared/observe"

import "./viewport-popover.css"

const viewportProperties = ["--sheet-viewport", "--sheet-offset", "--sheet-viewport-width",
  "--sheet-viewport-left", "--sheet-viewport-top"] as const

export function observeSheetViewport(element: HTMLElement | null): Subscription | undefined {
  const viewport = window.visualViewport
  if (!element || !viewport) return

  let subscribed = true
  let previousZoomed: boolean | undefined
  const appliedValues: number[] = []
  const update = () => {
    const { height, width, offsetTop, offsetLeft, scale } = viewport
    const bottom = Math.max(0, window.innerHeight - (offsetTop + height))
    const values = [height, bottom, width, offsetLeft, offsetTop]
    const zoomed = scale > 1
    if (zoomed !== previousZoomed) {
      previousZoomed = zoomed
      element.toggleAttribute("data-page-zoomed", zoomed)
    }
    for (const [index, property] of viewportProperties.entries()) {
      const value = values[index]
      if (appliedValues[index] === value) continue
      appliedValues[index] = value
      element.style.setProperty(property, `${value}px`)
    }
  }

  update()
  viewport.addEventListener("resize", update, { passive: true })
  viewport.addEventListener("scroll", update, { passive: true })
  return {
    unsubscribe() {
      if (!subscribed) return
      subscribed = false
      viewport.removeEventListener("resize", update)
      viewport.removeEventListener("scroll", update)
      element.removeAttribute("data-page-zoomed")
      viewportProperties.forEach((property) => element.style.removeProperty(property))
    },
  }
}

export function observeSheetViewportRef(element: HTMLElement | null) {
  return observeSheetViewport(element)?.unsubscribe
}
