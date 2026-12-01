import type { ProjectDocument } from "@/entities/project"
import type { RenderedThumbnail } from "@/features/export-image"
import { thumbnailContentKey, thumbnailRequest } from "@/features/export-image/composition"
import { readMemoTypography } from "@/shared/styles"

import { prepareThumbnail } from "./prepare-export"

function readThumbnailInput(project: ProjectDocument, signal: AbortSignal) {
  signal.throwIfAborted()
  const theme = getComputedStyle(document.documentElement)
  return thumbnailRequest(project, {
    ink: theme.getPropertyValue("--text").trim(),
    memoTypography: readMemoTypography(theme),
  })
}

async function renderThumbnail(input: NonNullable<ReturnType<typeof thumbnailRequest>>, signal: AbortSignal) {
  const { blob } = await prepareThumbnail(input.request, input.scale, signal)
  return blob
}

export async function renderProjectThumbnail(project: ProjectDocument, signal: AbortSignal) {
  const thumbnail = readThumbnailInput(project, signal)
  if (thumbnail) return renderThumbnail(thumbnail, signal)
}

export async function refreshProjectThumbnail(project: ProjectDocument, signal: AbortSignal, previous?: RenderedThumbnail) {
  const thumbnail = readThumbnailInput(project, signal)
  if (!thumbnail) return undefined
  const contentKey = thumbnailContentKey(project.placements, thumbnail.request, thumbnail.scale)
  if (previous?.contentKey === contentKey) return previous
  const image = await renderThumbnail(thumbnail, signal)
  return { contentKey, image }
}
