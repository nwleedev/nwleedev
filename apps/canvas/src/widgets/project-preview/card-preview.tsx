import { LoaderCircle } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { ImageThumbnail } from "@/shared/ui"

import { useReadPreview } from "./preview-context"

type CardPreviewProps = { id: string }

export function CardPreview({ id }: CardPreviewProps) {
  const read = useReadPreview()
  const container = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<{ image: Blob | null | undefined }>()

  useEffect(() => {
    const element = container.current
    if (!element) return
    const controller = new AbortController()
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      observer.disconnect()
      void read(id, controller.signal).then(
        (image) => {
          if (!controller.signal.aborted) setPreview({ image })
        },
        () => {
          if (!controller.signal.aborted) setPreview({ image: null })
        },
      )
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      controller.abort()
    }
  }, [id, read])

  return (
    <div ref={container} className="canvas-preview-tile project-card-preview">
      {preview ? <ImageThumbnail original={preview.image} alt="캔버스 미리보기" /> : (
        <span role="progressbar" aria-label="미리보기를 불러오는 중입니다.">
          <LoaderCircle className="status-progress" aria-hidden="true" />
        </span>
      )}
    </div>
  )
}
