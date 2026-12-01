import { useLayoutEffect, useRef, type ReactNode } from "react"

import { observeKeyboardFocusBounds, wheelUnitInPixels } from "@/shared/input"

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
    if (mobile) return observeMobileScroll(body)

    const slot = previewSpace.current
    const preview = previewHost.current
    if (!slot || !preview) return

    const followScroll = () => {
      preview.style.transform = `translateY(${-body.scrollTop}px)`
    }

    const focusableContent = ".image-export-preview-host *, .image-export-scroll *"
    const stopRevealing = observeKeyboardFocusBounds(layout, focusableContent, (area, control) => {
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
      stopRevealing()
      preview.removeEventListener("wheel", scrollSettings)
    }
  }, [hidden, mobile])

  useLayoutEffect(() => {
    const body = scroller.current
    const layout = frame.current
    if (body && layout && !hidden) return revealActiveControl(body, mobile ? body : layout)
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

function revealControl(body: HTMLElement, area: DOMRectReadOnly, control: DOMRectReadOnly) {
  const top = control.top - area.top
  const bottom = control.bottom - area.bottom
  const shift = top < 0 || control.height > area.height ? top : Math.max(0, bottom)
  if (!shift) return false
  body.scrollBy(0, shift)
  return true
}

function revealActiveControl(body: HTMLElement, root: HTMLElement) {
  const { ownerDocument } = root
  const active = ownerDocument.activeElement
  if (!active || active === body || !root.contains(active)) return
  const control = active.closest(".percent-slider") ?? active
  const observer = new IntersectionObserver(([entry]) => {
    observer.disconnect()
    if (entry?.rootBounds && ownerDocument.activeElement === active) {
      revealControl(body, entry.rootBounds, entry.boundingClientRect)
    }
  }, { root })
  observer.observe(control)
  return () => observer.disconnect()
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
