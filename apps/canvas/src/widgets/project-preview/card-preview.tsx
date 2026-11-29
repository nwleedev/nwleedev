import { Image as ImageIcon, ImageOff, LoaderCircle } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { BlobImage } from "@/shared/ui"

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
      {previews === null && <PreviewError />}
      {previews?.length === 0 && (
        <span role="img" aria-label="이미지 없음">
          <ImageIcon aria-hidden="true" />
        </span>
      )}
      {previews?.map(({ id: imageId, blob }) => blob
        ? <BlobImage key={imageId} original={blob} alt="" />
        : <PreviewError key={imageId} />)}
    </div>
  )
}

function PreviewError() {
  return (
    <span className="project-card-preview-error" role="img" aria-label="미리보기를 불러오지 못했습니다.">
      <ImageOff aria-hidden="true" />
    </span>
  )
}
