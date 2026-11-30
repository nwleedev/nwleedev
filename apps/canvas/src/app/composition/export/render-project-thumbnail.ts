import type { ProjectDocument } from "@/entities/project"
import { thumbnailRequest } from "@/features/export-image/composition"
import { readMemoTypography } from "@/shared/styles"

import { prepareThumbnail } from "./prepare-export"

export async function renderProjectThumbnail(project: ProjectDocument, signal: AbortSignal) {
  signal.throwIfAborted()
  const theme = getComputedStyle(document.documentElement)
  const thumbnail = thumbnailRequest(project, {
    ink: theme.getPropertyValue("--text").trim(),
    memoTypography: readMemoTypography(theme),
  })
  if (!thumbnail) return undefined
  const { blob } = await prepareThumbnail(thumbnail.request, thumbnail.scale, signal)
  return blob
}
