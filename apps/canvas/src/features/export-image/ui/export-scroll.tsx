import { useLayoutEffect, useRef, type ReactNode } from "react"

import {
  observeKeyboardFocusBounds, observeViewportFocus, revealActiveControl, revealControl, wheelUnitInPixels,
} from "@/shared/input"
import type { Subscription } from "@/shared/observe"

type ExportScrollProps = {
  mobile: boolean
  hidden: boolean
  children: readonly [preview: ReactNode, controls: ReactNode, footer: ReactNode]
}

export function ExportScroll({ mobile, hidden, children: [previewContent, controls, footer] }: ExportScrollProps) {
  const frame = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const previewHost = useRef<HTMLDivElement>(null)
  const previewSpace = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const layout = frame.current
    const body = scroller.current
    if (!layout || hidden || !body) return
    if (mobile) return observeMobileScroll(body, layout).unsubscribe

    const slot = previewSpace.current
    const preview = previewHost.current
    if (!slot || !preview) return

    const followScroll = () => {
      preview.style.transform = `translateY(${-body.scrollTop}px)`
    }

    const focusableContent = ".image-export-preview-host *, .image-export-scroll *"
    const keyboardFocus = observeKeyboardFocusBounds(layout, focusableContent, (area, control) => {
      if (revealControl(body, area, control)) followScroll()
    })

    const scrollSettings = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || !event.deltaY) return
      const onPreview = event.target instanceof Element && event.target.closest(".export-preview-viewport")
      if (onPreview) return
      const unit = wheelUnitInPixels(event.deltaMode, () => body.clientHeight)
      body.scrollBy(0, event.deltaY * unit)
    }

    followScroll()
    const resize = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === body) preview.style.inlineSize = `${entry.contentBoxSize[0].inlineSize}px`
        if (entry.target === preview) slot.style.blockSize = `${entry.borderBoxSize[0].blockSize}px`
      }
    })
    resize.observe(body)
    resize.observe(preview, { box: "border-box" })
    body.addEventListener("scroll", followScroll, { passive: true })
    preview.addEventListener("wheel", scrollSettings, { passive: true })

    return () => {
      resize.disconnect()
      body.removeEventListener("scroll", followScroll)
      keyboardFocus.unsubscribe()
      preview.removeEventListener("wheel", scrollSettings)
    }
  }, [hidden, mobile])

  useLayoutEffect(() => {
    const body = scroller.current
    const layout = frame.current
    if (body && layout && !hidden) return revealActiveControl(body, mobile ? body : layout, ".percent-slider")?.unsubscribe
  }, [hidden, mobile])

  return <div ref={frame} className="image-export-scroll-layout" hidden={hidden}>
    {!mobile && <div ref={previewHost} className="image-export-preview-host">{previewContent}</div>}
    <div ref={scroller} className="image-export-scroll" role="region" aria-label="내보내기 설정" tabIndex={0}>
      <div className="image-export-layout">
        <div className="image-export-settings">
          {mobile ? previewContent : <div ref={previewSpace} aria-hidden="true" />}
          {controls}
        </div>
        {footer}
      </div>
      {mobile && <span className="image-export-scroll-end" aria-hidden="true" />}
    </div>
  </div>
}

function observeMobileScroll(body: HTMLDivElement, layout: HTMLDivElement): Subscription {
  const end = new IntersectionObserver(([entry]) => {
    body.toggleAttribute("data-more-below", !entry.isIntersecting)
  }, { root: body })
  const marker = body.querySelector(".image-export-scroll-end")
  if (marker) end.observe(marker)

  const focusableContent = ".image-export-scroll *"
  const keyboardFocus = observeKeyboardFocusBounds(layout, focusableContent, (area, control) => {
    revealControl(body, area, control)
  })
  const viewportFocus = observeViewportFocus(body, () => revealActiveControl(body, layout, focusableContent))

  let release = 0
  const restorePointerScroll = () => {
    cancelAnimationFrame(release)
    body.removeAttribute("data-preview-navigation")
  }
  const isolatePreviewKeys = (event: KeyboardEvent) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return
    if (!(event.target instanceof Element) || !event.target.matches(".export-preview-navigation")) return
    body.setAttribute("data-preview-navigation", "")
    cancelAnimationFrame(release)
    release = requestAnimationFrame(() => {
      release = requestAnimationFrame(restorePointerScroll)
    })
  }
  body.addEventListener("keydown", isolatePreviewKeys, true)
  body.addEventListener("focusout", restorePointerScroll)
  return {
    unsubscribe() {
      end.disconnect()
      end.takeRecords()
      keyboardFocus.unsubscribe()
      viewportFocus?.unsubscribe()
      body.removeAttribute("data-more-below")
      body.removeEventListener("keydown", isolatePreviewKeys, true)
      body.removeEventListener("focusout", restorePointerScroll)
      restorePointerScroll()
    },
  }
}
