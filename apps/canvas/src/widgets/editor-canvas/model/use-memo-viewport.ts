import { useSyncExternalStore, type RefObject } from "react"

import type { Rect } from "@/entities/project"

import type { Viewport } from "./viewport"

function subscribeToViewport(change: () => void) {
  const viewport = window.visualViewport
  viewport?.addEventListener("resize", change)
  viewport?.addEventListener("scroll", change)
  window.addEventListener("resize", change)
  window.addEventListener("scroll", change)
  return () => {
    viewport?.removeEventListener("resize", change)
    viewport?.removeEventListener("scroll", change)
    window.removeEventListener("resize", change)
    window.removeEventListener("scroll", change)
  }
}

function ignoreViewport() {
  return () => {}
}

export function useMemoViewportOffset(canvas: RefObject<HTMLDivElement | null>, memo: Rect | undefined, view: Viewport) {
  return useSyncExternalStore(memo ? subscribeToViewport : ignoreViewport, () => {
    if (!memo || !canvas.current) return 0
    const viewport = window.visualViewport
    const canvasTop = canvas.current.getBoundingClientRect().top
    const viewportTop = viewport?.offsetTop ?? 0
    const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight)
    const visibleTop = Math.max(canvasTop, viewportTop)
    if (viewportBottom <= visibleTop) return 0

    const memoTop = canvasTop + view.y + (memo.y * view.scale)
    const visibleHeight = Math.min(memo.height * view.scale, viewportBottom - visibleTop)
    const targetTop = Math.min(Math.max(memoTop, visibleTop), viewportBottom - visibleHeight)
    return targetTop - memoTop
  })
}
