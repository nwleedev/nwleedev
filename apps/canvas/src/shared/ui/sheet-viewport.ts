import "./viewport-sheet.css"

export function observeSheetViewport(sheet: HTMLElement | null) {
  const viewport = window.visualViewport
  if (!sheet || !viewport) return

  const update = () => {
    const bottom = Math.max(0, window.innerHeight - (viewport.offsetTop + viewport.height))
    sheet.toggleAttribute("data-page-zoomed", viewport.scale > 1)
    sheet.style.setProperty("--sheet-viewport", `${viewport.height}px`)
    sheet.style.setProperty("--sheet-offset", `${bottom}px`)
    sheet.style.setProperty("--sheet-viewport-width", `${viewport.width}px`)
    sheet.style.setProperty("--sheet-viewport-left", `${viewport.offsetLeft}px`)
  }

  update()
  viewport.addEventListener("resize", update, { passive: true })
  viewport.addEventListener("scroll", update, { passive: true })
  return () => {
    viewport.removeEventListener("resize", update)
    viewport.removeEventListener("scroll", update)
    sheet.removeAttribute("data-page-zoomed")
    sheet.style.removeProperty("--sheet-viewport")
    sheet.style.removeProperty("--sheet-offset")
    sheet.style.removeProperty("--sheet-viewport-width")
    sheet.style.removeProperty("--sheet-viewport-left")
  }
}
