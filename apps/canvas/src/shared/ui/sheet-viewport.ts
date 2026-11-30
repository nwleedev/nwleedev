import "./viewport-sheet.css"

const viewportProperties = ["--sheet-viewport", "--sheet-offset", "--sheet-viewport-width",
  "--sheet-viewport-left", "--sheet-viewport-top"] as const

export function observeSheetViewport(...elements: (HTMLElement | null)[]) {
  const viewport = window.visualViewport
  const hosts = elements.filter((element) => element !== null)
  if (!hosts.length || !viewport) return

  const update = () => {
    const { height, width, offsetTop, offsetLeft, scale } = viewport
    const bottom = Math.max(0, window.innerHeight - (offsetTop + height))
    const values = [height, bottom, width, offsetLeft, offsetTop]
    for (const host of hosts) {
      host.toggleAttribute("data-page-zoomed", scale > 1)
      viewportProperties.forEach((property, index) => host.style.setProperty(property, `${values[index]}px`))
    }
  }

  update()
  viewport.addEventListener("resize", update, { passive: true })
  viewport.addEventListener("scroll", update, { passive: true })
  return () => {
    viewport.removeEventListener("resize", update)
    viewport.removeEventListener("scroll", update)
    for (const host of hosts) {
      host.removeAttribute("data-page-zoomed")
      viewportProperties.forEach((property) => host.style.removeProperty(property))
    }
  }
}
