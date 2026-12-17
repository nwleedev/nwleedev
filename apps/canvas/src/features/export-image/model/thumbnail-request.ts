import type { ProjectDocument, Size } from "@/entities/project"

import {
  exportGroups,
  exportImages,
  exportStandaloneMemos,
  requestBounds,
  type ExportRequest,
} from "./request"

const thumbnailSize = 320

export type RenderedThumbnail = { contentKey: string; image: Blob; scale: number }

export function thumbnailContentKey(placements: ProjectDocument["placements"], request: ExportRequest) {
  const sourceIds = new Map(placements.map(({ id, assetId }) => [id, assetId]))
  const images = request.images.map(({ id, zIndex, groupId, rect, opacity, crop, border, badge }) => [
    sourceIds.get(id),
    zIndex,
    groupId,
    rect,
    opacity,
    crop,
    border,
    badge,
  ])
  return JSON.stringify([
    request.bounds,
    request.ink,
    request.badgePaint,
    request.memoTypography,
    images,
    request.groups,
    request.memos,
  ])
}

export function thumbnailRequest(
  document: ProjectDocument,
  style: Required<Pick<ExportRequest, "ink" | "memoTypography">> & Pick<ExportRequest, "badgePaint">,
  size?: Size,
) {
  const images = exportImages(document)
  if (images.length !== document.placements.length) throw new Error("Project image unavailable")
  const groups = exportGroups(document)
  const memos = exportStandaloneMemos(document)

  const bounds = requestBounds(images, 0, undefined, groups, memos)
  if (!bounds) return undefined
  const { width, height } = bounds
  const validWidth = Number.isFinite(width) && (width > 0)
  const validHeight = Number.isFinite(height) && (height > 0)
  if (!validWidth || !validHeight) throw new Error("Invalid project preview bounds")

  const limit = size ? Math.min(size.width / width, size.height / height) : thumbnailSize / Math.max(width, height)
  const scale = Math.min(1, limit)
  const request: ExportRequest = {
    bounds,
    images,
    groups,
    memos,
    format: "png",
    quality: 1,
    ...style,
  }
  return { request, scale }
}
