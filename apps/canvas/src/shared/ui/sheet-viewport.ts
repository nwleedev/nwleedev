import type { Subscription } from "@/shared/observe"

import "./viewport-sheet.css"

const viewportProperties = ["--sheet-viewport", "--sheet-offset", "--sheet-viewport-width",
  "--sheet-viewport-left", "--sheet-viewport-top"] as const

export function observeSheetViewport(...elements: (HTMLElement | null)[]): Subscription | undefined {
  const viewport = window.visualViewport
  const hosts = elements.filter((element) => element !== null)
  if (!hosts.length || !viewport) return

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
      for (const host of hosts) host.toggleAttribute("data-page-zoomed", zoomed)
    }
    for (const [index, property] of viewportProperties.entries()) {
      const value = values[index]
      if (appliedValues[index] === value) continue
      appliedValues[index] = value
      const pixels = `${value}px`
      for (const host of hosts) host.style.setProperty(property, pixels)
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
      for (const host of hosts) {
        host.removeAttribute("data-page-zoomed")
        viewportProperties.forEach((property) => host.style.removeProperty(property))
      }
    },
  }
}

export function observeSheetViewportRef(element: HTMLElement | null) {
  return observeSheetViewport(element)?.unsubscribe
}
