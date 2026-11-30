import { useMemo, useSyncExternalStore, type RefObject } from "react"

import type { Rect } from "@/entities/project"

import type { Viewport } from "./viewport"

type VisibleArea = { canvasTop: number; top: number; bottom: number }
type MemoFrame = { offset: number; height: number }

function observeMemoViewport(canvas: RefObject<HTMLDivElement | null>, active: boolean) {
  let area: VisibleArea | undefined
  let memoFrame: MemoFrame | undefined

  function subscribe(change: () => void) {
    const element = canvas.current
    if (!active || !element) return () => {}

    const viewport = window.visualViewport
    const listeners = new AbortController()
    const options = { passive: true, signal: listeners.signal }
    let canvasTop: number | undefined
    let frame: number | undefined

    const measure = () => {
      frame = undefined
      canvasTop ??= element.getBoundingClientRect().top
      const top = viewport?.offsetTop ?? 0
      const bottom = top + (viewport?.height ?? window.innerHeight)
      const sameCanvas = area?.canvasTop === canvasTop
      const sameViewport = area?.top === top && area?.bottom === bottom
      if (sameCanvas && sameViewport) return
      area = { canvasTop, top, bottom }
      change()
    }

    const schedule = () => { frame ??= requestAnimationFrame(measure) }
    const layoutChanged = () => {
      canvasTop = undefined
      schedule()
    }
    const resize = new ResizeObserver(layoutChanged)
    resize.observe(element)
    window.addEventListener("resize", layoutChanged, options)
    window.addEventListener("scroll", layoutChanged, options)
    viewport?.addEventListener("resize", schedule, options)
    viewport?.addEventListener("scroll", schedule, options)
    measure()

    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      resize.disconnect()
      listeners.abort()
    }
  }

  function getFrame(memo: Rect | undefined, view: Viewport) {
    if (!memo || !area) return undefined

    const { canvasTop, top, bottom } = area
    const visibleTop = Math.max(canvasTop, top)
    if (bottom <= visibleTop) return undefined

    const memoTop = canvasTop + view.y + (memo.y * view.scale)
    const height = Math.min(memo.height, (bottom - visibleTop) / view.scale)
    const targetTop = Math.min(Math.max(memoTop, visibleTop), bottom - (height * view.scale))
    const offset = targetTop - memoTop
    if (memoFrame?.height === height && memoFrame.offset === offset) return memoFrame
    memoFrame = { offset, height }
    return memoFrame
  }

  return { subscribe, getFrame }
}

export function useMemoViewportFrame(canvas: RefObject<HTMLDivElement | null>, memo: Rect | undefined, view: Viewport) {
  const active = memo !== undefined
  const observer = useMemo(() => observeMemoViewport(canvas, active), [canvas, active])
  return useSyncExternalStore(observer.subscribe, () => observer.getFrame(memo, view))
}
