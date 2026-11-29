import { LoaderCircle } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { ImageThumbnail } from "@/shared/ui"

import { useReadPreview, type PreviewImage } from "./preview-context"

type CardPreviewProps = { id: string }

export function CardPreview({ id }: CardPreviewProps) {
  const read = useReadPreview()
  const container = useRef<HTMLDivElement>(null)
  const [previews, setPreviews] = useState<readonly PreviewImage[] | null>()

  useEffect(() => {
    const element = container.current
    if (!element) return
    const controller = new AbortController()
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      observer.disconnect()
      void read(id, controller.signal).then(
        (images) => {
          if (!controller.signal.aborted) setPreviews(images ?? null)
        },
        () => {
          if (!controller.signal.aborted) setPreviews(null)
        },
      )
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      controller.abort()
    }
  }, [id, read])

  const multiple = (previews?.length ?? 0) > 1

  return (
    <div ref={container} className="project-card-preview" data-multiple={multiple}>
      {previews === undefined && (
        <span role="progressbar" aria-label="미리보기를 불러오는 중입니다.">
          <LoaderCircle className="status-progress" aria-hidden="true" />
        </span>
      )}
      {previews === null && <ImageThumbnail original={null} alt="" />}
      {previews?.length === 0 && <ImageThumbnail alt="" />}
      {previews?.map(({ id: imageId, blob }) => <ImageThumbnail key={imageId} original={blob ?? null} alt="" />)}
    </div>
  )
}
