import { useEffect, useRef, type ReactNode } from "react"

type ExportScrollProps = {
  mobile: boolean
  hidden: boolean
  children: ReactNode
}

export function ExportScroll({ mobile, hidden, children }: ExportScrollProps) {
  const scroll = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const viewport = scroll.current
    const marker = end.current
    if (!mobile || hidden || !viewport || !marker) return
    const observer = new IntersectionObserver(([entry]) => {
      viewport.toggleAttribute("data-more-below", !entry.isIntersecting)
    }, { root: viewport })
    observer.observe(marker)
    return () => {
      observer.disconnect()
      viewport.removeAttribute("data-more-below")
    }
  }, [hidden, mobile])

  return <div ref={scroll} className="image-export-scroll" hidden={hidden} role="region"
    aria-label="내보내기 설정" tabIndex={0}>
    {children}
    {mobile && <span ref={end} className="image-export-scroll-end" aria-hidden="true" />}
  </div>
}
