import { useEffect, useRef, useState } from "react"

import { BlobImage } from "@/shared/ui"

import { useReadPreview, type PreviewImage } from "./preview-context"

type CardPreviewProps = { id: string }

export function CardPreview({ id }: CardPreviewProps) {
  const read = useReadPreview()
  const container = useRef<HTMLDivElement>(null)
  const [previews, setPreviews] = useState<readonly PreviewImage[]>()

  useEffect(() => {
    const element = container.current
    if (!element) return
    const controller = new AbortController()
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      observer.disconnect()
      void read(id, controller.signal).then((images) => {
        if (!controller.signal.aborted && images) setPreviews(images)
      }).catch(() => undefined)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      controller.abort()
    }
  }, [id, read])

  return <div ref={container} className="project-preview project-card-preview">
    {previews?.map(({ id: imageId, blob }) => <BlobImage key={imageId} original={blob} alt="" />)}
  </div>
}
