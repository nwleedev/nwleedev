import { useEffect, useRef, useState } from "react"

import { BlobImage } from "@/shared/ui"

import { useReadPreview } from "./preview-context"

type Props = { id: string }

export function CardPreview({ id }: Props) {
  const read = useReadPreview()
  const container = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<Blob>()

  useEffect(() => {
    const element = container.current
    if (!element) return
    const controller = new AbortController()
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      observer.disconnect()
      void read(id, controller.signal).then((image) => {
        if (!controller.signal.aborted) setPreview(image)
      }).catch(() => undefined)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      controller.abort()
    }
  }, [id, read])

  return <div ref={container} className="project-preview">
    {preview && <BlobImage original={preview} alt="" />}
  </div>
}
