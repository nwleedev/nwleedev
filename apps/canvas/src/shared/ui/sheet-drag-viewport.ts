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

  const start = (event: TouchEvent) => {
    if (event.touches.length !== 1 || anchoredHeight !== undefined) return

    const offset = adjustment?.playState === "running" ? verticalTranslation(sheet, view) : 0
    adjustment?.cancel()
    anchoredHeight = view.innerHeight + offset
    sheet.style.translate = `0 calc(${anchoredHeight}px - 100dvh)`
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
  return {
    unsubscribe() {
      sheet.removeEventListener("touchstart", start)
      sheet.removeEventListener("touchend", finish)
      sheet.removeEventListener("touchcancel", finish)
      adjustment?.cancel()
      sheet.style.removeProperty("translate")
    },
  }
}
