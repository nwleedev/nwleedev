import { LoaderCircle } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { ImageThumbnail } from "@/shared/ui"

import { useReadPreview } from "./preview-context"

type CardPreviewProps = { id: string; revision: number }

export function CardPreview({ id, revision }: CardPreviewProps) {
  const read = useReadPreview()
  const container = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<{ revision: number; image: Blob | null | undefined }>()
  const displayed = preview && (preview.revision === revision || preview.image) ? preview : undefined

  useEffect(() => {
    const element = container.current
    if (!element) return
    let pending: AbortController | undefined
    let disposed = false
    const observer = new IntersectionObserver((entries) => {
      if (disposed) return
      if (!entries.at(-1)?.isIntersecting) {
        pending?.abort()
        pending = undefined
        return
      }
      if (pending) return

      const controller = new AbortController()
      pending = controller
      void read(id, controller.signal).catch(() => null).then((image) => {
        if (controller.signal.aborted) return
        pending = undefined
        observer.disconnect()
        setPreview({ revision, image })
      })
    })

    observer.observe(element)
    return () => {
      disposed = true
      observer.disconnect()
      pending?.abort()
    }
  }, [id, read, revision])

  return (
    <div ref={container} className="canvas-preview-tile project-card-preview">
      {displayed ? <ImageThumbnail original={displayed.image} alt="캔버스 미리보기" /> : (
        <span role="progressbar" aria-label="미리보기를 불러오는 중입니다.">
          <LoaderCircle className="status-progress" aria-hidden="true" />
        </span>
      )}
    </div>
  )
}
