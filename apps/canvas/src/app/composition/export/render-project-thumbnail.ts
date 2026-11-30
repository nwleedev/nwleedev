import type { ProjectDocument } from "@/entities/project"
import { thumbnailRequest } from "@/features/export-image/composition"

import { prepareThumbnail } from "./prepare-export"

export async function renderProjectThumbnail(project: ProjectDocument, signal: AbortSignal) {
  signal.throwIfAborted()
  const ink = getComputedStyle(document.documentElement).getPropertyValue("--text").trim()
  const thumbnail = thumbnailRequest(project, ink)
  if (!thumbnail) return undefined
  const { blob } = await prepareThumbnail(thumbnail.request, thumbnail.scale, signal)
  return blob
}
