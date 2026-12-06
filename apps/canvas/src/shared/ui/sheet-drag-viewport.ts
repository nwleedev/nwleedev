import type { Subscription } from "@/shared/observe"

const viewportAdjustmentDuration = 100

function verticalTranslation(element: HTMLElement, view: Window) {
  const [, y] = view.getComputedStyle(element).translate.split(" ")
  return Number.parseFloat(y ?? "") || 0
}

export function observeSheetDragViewport(sheet: HTMLElement): Subscription | undefined {
  const view = sheet.ownerDocument.defaultView
  if (!view) return

  let anchoredHeight: number | undefined
  let adjustment: Animation | undefined
  const motion = view.matchMedia("(prefers-reduced-motion: reduce)")
  const viewport = view.visualViewport

  const preservePosition = () => {
    if (anchoredHeight === undefined) return
    const offset = anchoredHeight - view.innerHeight
    if (offset) sheet.style.translate = `0 ${offset}px`
    else sheet.style.removeProperty("translate")
  }

  const start = (event: TouchEvent) => {
    if (event.touches.length !== 1 || anchoredHeight !== undefined) return

    const offset = adjustment?.playState === "running" ? verticalTranslation(sheet, view) : 0
    adjustment?.cancel()
    anchoredHeight = view.innerHeight + offset
    if (offset) preservePosition()
  }

  const finish = (event: TouchEvent) => {
    if (event.touches.length > 0 || anchoredHeight === undefined) return

    const moved = anchoredHeight !== view.innerHeight
    anchoredHeight = undefined
    const offset = moved ? verticalTranslation(sheet, view) : 0
    sheet.style.removeProperty("translate")
    if (!offset || motion.matches) return

    adjustment = sheet.animate(
      [{ translate: `0 ${offset}px` }, { translate: "0 0" }],
      { duration: viewportAdjustmentDuration, easing: "linear" },
    )
  }

  sheet.addEventListener("touchstart", start, { passive: true })
  sheet.addEventListener("touchend", finish, { passive: true })
  sheet.addEventListener("touchcancel", finish, { passive: true })
  view.addEventListener("resize", preservePosition, { passive: true })
  viewport?.addEventListener("resize", preservePosition, { passive: true })
  return {
    unsubscribe() {
      sheet.removeEventListener("touchstart", start)
      sheet.removeEventListener("touchend", finish)
      sheet.removeEventListener("touchcancel", finish)
      view.removeEventListener("resize", preservePosition)
      viewport?.removeEventListener("resize", preservePosition)
      adjustment?.cancel()
      sheet.style.removeProperty("translate")
    },
  }
}
