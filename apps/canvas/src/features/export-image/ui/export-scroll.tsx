import { useLayoutEffect, useRef, type ReactNode } from "react"

import { wheelUnitInPixels } from "@/shared/input"

type ExportScrollProps = {
  mobile: boolean
  hidden: boolean
  children: readonly [preview: ReactNode, controls: ReactNode, footer: ReactNode]
}

export function ExportScroll({ mobile, hidden, children: [previewContent, controls, footer] }: ExportScrollProps) {
  const frame = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const layout = frame.current
    const body = scroller.current
    if (!layout || hidden || !body) return
    if (mobile) return observeMobileScroll(body)

    const slot = layout.querySelector<HTMLDivElement>(".image-export-preview-slot")
    const preview = layout.querySelector<HTMLDivElement>(".image-export-preview-host")
    if (!slot || !preview) return

    const followScroll = () => {
      preview.style.transform = `translateY(${-body.scrollTop}px)`
    }

    const positionPreview = () => {
      const origin = layout.getBoundingClientRect()
      const bounds = slot.getBoundingClientRect()
      const offset = body.scrollTop
      preview.style.left = `${bounds.left - origin.left}px`
      preview.style.top = `${bounds.top - origin.top + offset}px`
      preview.style.width = `${bounds.width}px`
      preview.style.transform = `translateY(${-offset}px)`
    }

    const revealFocus = (event: FocusEvent) => {
      const target = event.target
      if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) return
      const area = layout.getBoundingClientRect()
      const control = target.getBoundingClientRect()
      const top = control.top - area.top
      const bottom = control.bottom - area.bottom
      const shift = top < 0 || control.height > area.height ? top : Math.max(0, bottom)
      if (!shift) return
      body.scrollBy(0, shift)
      followScroll()
    }

    const scrollSettings = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || !event.deltaY) return
      const onPreview = event.target instanceof Element && event.target.closest(".export-preview-viewport")
      if (onPreview) return
      const unit = wheelUnitInPixels(event.deltaMode, () => body.clientHeight)
      body.scrollBy(0, event.deltaY * unit)
    }

    positionPreview()
    const resize = new ResizeObserver((entries) => {
      const previewEntry = entries.find((entry) => entry.target === preview)
      if (entries.some((entry) => entry.target !== preview)) positionPreview()
      if (previewEntry) slot.style.blockSize = `${previewEntry.borderBoxSize[0].blockSize}px`
    })
    resize.observe(body)
    resize.observe(slot)
    resize.observe(preview, { box: "border-box" })
    body.addEventListener("scroll", followScroll, { passive: true })
    preview.addEventListener("focusin", revealFocus)
    preview.addEventListener("wheel", scrollSettings, { passive: true })

    return () => {
      resize.disconnect()
      body.removeEventListener("scroll", followScroll)
      preview.removeEventListener("focusin", revealFocus)
      preview.removeEventListener("wheel", scrollSettings)
    }
  }, [hidden, mobile])

  return <div ref={frame} className="image-export-scroll-layout" hidden={hidden}>
    {!mobile && <div className="image-export-preview-host">{previewContent}</div>}
    <div ref={scroller} className="image-export-scroll" role="region" aria-label="내보내기 설정" tabIndex={0}>
      <div className="image-export-layout">
        <div className="image-export-settings">
          {mobile ? previewContent : <div className="image-export-preview-slot" aria-hidden="true" />}
          {controls}
        </div>
        {footer}
      </div>
      {mobile && <span className="image-export-scroll-end" aria-hidden="true" />}
    </div>
  </div>
}

function observeMobileScroll(body: HTMLDivElement) {
  const end = new IntersectionObserver(([entry]) => {
    body.toggleAttribute("data-more-below", !entry.isIntersecting)
  }, { root: body })
  const marker = body.querySelector(".image-export-scroll-end")
  if (marker) end.observe(marker)

  let release = 0
  const restorePointerScroll = () => {
    cancelAnimationFrame(release)
    body.removeAttribute("data-preview-navigation")
  }
  const isolatePreviewKeys = (event: KeyboardEvent) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return
    if (!(event.target instanceof Element) || !event.target.matches(".export-preview-viewport")) return
    body.setAttribute("data-preview-navigation", "")
    cancelAnimationFrame(release)
    release = requestAnimationFrame(() => {
      release = requestAnimationFrame(restorePointerScroll)
    })
  }
  body.addEventListener("keydown", isolatePreviewKeys, true)
  body.addEventListener("focusout", restorePointerScroll)
  return () => {
    end.disconnect()
    body.removeAttribute("data-more-below")
    body.removeEventListener("keydown", isolatePreviewKeys, true)
    body.removeEventListener("focusout", restorePointerScroll)
    restorePointerScroll()
  }
}
