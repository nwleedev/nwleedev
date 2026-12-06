import { useState, type PropsWithChildren } from "react"

import type { Size } from "@/entities/project"
import type { RenderedThumbnail } from "@/features/export-image"
import { ReadPreviewContext } from "@/widgets/project-preview/composition"

import { projects } from "../storage/browser-projects"

const previewCacheBudget = 8 * 1024 * 1024

function previewBytes({ contentKey, image }: RenderedThumbnail) {
  return image.size + (contentKey.length * Uint16Array.BYTES_PER_ELEMENT)
}

function createPreviewReader() {
  const previews = new Map<string, RenderedThumbnail>()
  let retainedBytes = 0

  return async (id: string, size: Size, signal: AbortSignal, previous?: RenderedThumbnail) => {
    signal.throwIfAborted()
    const saved = await projects.readDocument(id)
    if (!saved) throw new Error("Project unavailable")
    const candidate = previous ?? previews.get(id)
    const { refreshProjectThumbnail } = await import("./render-project-thumbnail")
    const thumbnail = await refreshProjectThumbnail(saved, size, signal, candidate)
    signal.throwIfAborted()

    const cached = previews.get(id)
    if (cached) {
      retainedBytes -= previewBytes(cached)
      previews.delete(id)
    }
    if (!thumbnail) return undefined

    const bytes = previewBytes(thumbnail)
    if (bytes > previewCacheBudget) return thumbnail
    previews.set(id, thumbnail)
    retainedBytes += bytes
    for (const [projectId, preview] of previews) {
      if (retainedBytes <= previewCacheBudget) break
      retainedBytes -= previewBytes(preview)
      previews.delete(projectId)
    }
    return thumbnail
  }
}

export function ProjectPreviewProvider({ children }: PropsWithChildren) {
  const [readCardPreview] = useState(createPreviewReader)
  return <ReadPreviewContext value={readCardPreview}>{children}</ReadPreviewContext>
}
