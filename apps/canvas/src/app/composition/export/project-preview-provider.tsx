import { useState, type PropsWithChildren } from "react"

import type { Size } from "@/entities/project"
import type { RenderedThumbnail } from "@/features/export-image"
import { ReadPreviewContext } from "@/widgets/project-preview/composition"

import { projects } from "../storage/browser-projects"

const previewCacheBudget = 8 * 1024 * 1024
const previewTimeoutMs = 15_000

function previewBytes({ contentKey, image }: RenderedThumbnail) {
  return image.size + (contentKey.length * Uint16Array.BYTES_PER_ELEMENT)
}

async function readThumbnail(id: string, size: Size, cardSignal: AbortSignal, previous?: RenderedThumbnail) {
  cardSignal.throwIfAborted()
  const deadline = new AbortController()
  const signal = AbortSignal.any([cardSignal, deadline.signal])
  const aborted = new Promise<never>((_, reject) => {
    signal.onabort = () => reject(signal.reason)
  })
  const timer = window.setTimeout(() => deadline.abort(), previewTimeoutMs)
  try {
    const saved = await Promise.race([projects.readDocument(id), aborted])
    if (!saved) throw new Error("Project unavailable")
    const { refreshProjectThumbnail } = await Promise.race([import("./render-project-thumbnail"), aborted])
    return await refreshProjectThumbnail(saved, size, signal, previous)
  } finally {
    window.clearTimeout(timer)
    signal.onabort = null
  }
}

function createPreviewReader() {
  const previews = new Map<string, RenderedThumbnail>()
  let retainedBytes = 0

  return async (id: string, size: Size, signal: AbortSignal, previous?: RenderedThumbnail) => {
    const candidate = previous ?? previews.get(id)
    const thumbnail = await readThumbnail(id, size, signal, candidate)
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
