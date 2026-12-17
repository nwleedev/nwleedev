import { LoaderCircle } from "lucide-react"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import type { Size } from "@/entities/project"
import type { RenderedThumbnail } from "@/features/export-image"
import { ImageThumbnail } from "@/shared/ui"

import { observeCard } from "./observe-card"
import { useReadPreview } from "./preview-context"

type CardPreviewProps = { id: string; revision: number }

function fits(available: Size | undefined, desired: Size) {
  return available && available.width >= desired.width && available.height >= desired.height
}

export function CardPreview({ id, revision }: CardPreviewProps) {
  const read = useReadPreview()
  const container = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<{ revision: number; thumbnail: RenderedThumbnail | null | undefined }>()
  const displayed = preview && (preview.revision === revision || preview.thumbnail) ? preview : undefined
  const readPrevious = useEffectEvent(() => preview?.thumbnail ?? undefined)

  useEffect(() => {
    const element = container.current
    if (!element) return
    let completed: Size | undefined
    let pending: { size: Size; controller: AbortController } | undefined
    const { unsubscribe } = observeCard(element, (size) => {
      if (!size) {
        pending?.controller.abort()
        pending = undefined
        return
      }
      if (fits(completed, size) || fits(pending?.size, size)) return

      pending?.controller.abort()
      const controller = new AbortController()
      pending = { size, controller }
      const previous = readPrevious()
      void read(id, size, controller.signal, previous).catch(() => null).then((thumbnail) => {
        if (controller.signal.aborted) return
        pending = undefined
        if (thumbnail === null && completed) return
        completed = size
        if (!thumbnail) unsubscribe()
        if (thumbnail && thumbnail === previous) return
        setPreview({ revision, thumbnail })
      })
    })

    return () => {
      unsubscribe()
      pending?.controller.abort()
    }
  }, [id, read, revision])

  return (
    <div ref={container} className="canvas-preview-tile project-card-preview" role="group" aria-label="캔버스 미리보기 영역">
      {displayed ? <ImageThumbnail original={displayed.thumbnail === null ? null : displayed.thumbnail?.image} alt="캔버스 미리보기" /> : (
        <span role="progressbar" aria-label="미리보기를 불러오는 중입니다.">
          <LoaderCircle className="status-progress" aria-hidden="true" />
        </span>
      )}
    </div>
  )
}
