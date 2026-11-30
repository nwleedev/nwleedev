import type { ProjectDocument } from "@/entities/project"

import { exportImages, requestBounds, type ExportRequest } from "./request"

const thumbnailSize = 320

export function thumbnailRequest(document: ProjectDocument, style: Required<Pick<ExportRequest, "ink" | "memoTypography">>) {
  const images = exportImages(document)
  if (images.length !== document.placements.length) throw new Error("Project image unavailable")

  const bounds = requestBounds(images, 0)
  if (!bounds) return undefined
  const { width, height } = bounds
  const validWidth = Number.isFinite(width) && (width > 0)
  const validHeight = Number.isFinite(height) && (height > 0)
  if (!validWidth || !validHeight) throw new Error("Invalid project preview bounds")

  const scale = Math.min(1, thumbnailSize / Math.max(width, height))
  const request: ExportRequest = { bounds, images, format: "png", quality: 1, ...style }
  return { request, scale }
}
