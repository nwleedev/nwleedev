import type { PropsWithChildren } from "react"

import { thumbnailRequest } from "@/features/export-image/composition"
import { ReadPreviewContext } from "@/widgets/project-preview/composition"

import { projects } from "../storage/browser-projects"
import { prepareThumbnail } from "./prepare-export"

async function readCardPreview(id: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const saved = await projects.readDocument(id)
  if (!saved) throw new Error("Project unavailable")
  signal.throwIfAborted()
  const theme = getComputedStyle(document.documentElement)
  const ink = theme.getPropertyValue("--text").trim()
  const preview = thumbnailRequest(saved, ink)
  if (!preview) return undefined
  const { blob } = await prepareThumbnail(preview.request, preview.scale, signal)
  return blob
}

export function ProjectPreviewProvider({ children }: PropsWithChildren) {
  return <ReadPreviewContext value={readCardPreview}>{children}</ReadPreviewContext>
}
