import type { PropsWithChildren } from "react"

import { thumbnailRequests } from "@/features/export-image/composition"
import { ReadPreviewContext } from "@/widgets/project-preview/composition"

import { projects } from "../storage/browser-projects"
import { prepareThumbnail } from "./prepare-export"

async function readCardPreview(id: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const saved = await projects.readDocument(id)
  if (!saved) return undefined
  signal.throwIfAborted()
  const theme = getComputedStyle(document.documentElement)
  const ink = theme.getPropertyValue("--text").trim()
  const previews = []

  for (const { id, request, scale } of thumbnailRequests(saved, ink)) {
    signal.throwIfAborted()
    try {
      const { blob } = await prepareThumbnail(request, scale, signal)
      previews.push({ id, blob })
    } catch {
      signal.throwIfAborted()
      previews.push({ id, blob: null })
    }
  }

  return previews
}

export function ProjectPreviewProvider({ children }: PropsWithChildren) {
  return <ReadPreviewContext value={readCardPreview}>{children}</ReadPreviewContext>
}
