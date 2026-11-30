import { useLayoutEffect, useRef, type ReactNode } from "react"

import { wheelUnitInPixels } from "@/shared/input"

type ExportScrollProps = {
  mobile: boolean
  hidden: boolean
  children: ReactNode
}

export function ExportScroll({ mobile, hidden, children }: ExportScrollProps) {
  const frame = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const layout = frame.current
    if (!layout || hidden) return
    const body = layout.querySelector<HTMLDivElement>(".image-export-scroll")
    const slot = layout.querySelector<HTMLDivElement>(".image-export-preview-slot")
    const preview = layout.querySelector<HTMLDivElement>(".image-export-preview-host")
    if (!body || !slot || !preview) return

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
      if (!mobile && onPreview) return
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

    const marker = body.querySelector(".image-export-scroll-end")
    const end = marker && new IntersectionObserver(([entry]) => {
      body.toggleAttribute("data-more-below", !entry.isIntersecting)
    }, { root: body })
    if (marker && end) end.observe(marker)

    return () => {
      resize.disconnect()
      body.removeEventListener("scroll", followScroll)
      preview.removeEventListener("focusin", revealFocus)
      preview.removeEventListener("wheel", scrollSettings)
      end?.disconnect()
      body.removeAttribute("data-more-below")
    }
  }, [hidden, mobile])

  return <div ref={frame} className="image-export-scroll-layout" hidden={hidden}>{children}</div>
}
