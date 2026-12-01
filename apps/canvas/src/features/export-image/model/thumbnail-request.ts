import type { ProjectDocument, Size } from "@/entities/project"

import { exportImages, requestBounds, type ExportRequest } from "./request"

const thumbnailSize = 320

export type RenderedThumbnail = { contentKey: string; image: Blob; scale: number }

export function thumbnailContentKey(placements: ProjectDocument["placements"], request: ExportRequest) {
  const sourceIds = new Map(placements.map(({ id, assetId }) => [id, assetId]))
  const images = request.images.map(({ id, rect, opacity, crop, memo }) => [sourceIds.get(id), rect, opacity, crop, memo])
  return JSON.stringify([request.bounds, request.ink, request.memoTypography, images])
}

export function thumbnailRequest(document: ProjectDocument, style: Required<Pick<ExportRequest, "ink" | "memoTypography">>,
  size?: Size) {
  const images = exportImages(document)
  if (images.length !== document.placements.length) throw new Error("Project image unavailable")

  const bounds = requestBounds(images, 0)
  if (!bounds) return undefined
  const { width, height } = bounds
  const validWidth = Number.isFinite(width) && (width > 0)
  const validHeight = Number.isFinite(height) && (height > 0)
  if (!validWidth || !validHeight) throw new Error("Invalid project preview bounds")

  const limit = size ? Math.min(size.width / width, size.height / height) : thumbnailSize / Math.max(width, height)
  const scale = Math.min(1, limit)
  const request: ExportRequest = { bounds, images, format: "png", quality: 1, ...style }
  return { request, scale }
}
