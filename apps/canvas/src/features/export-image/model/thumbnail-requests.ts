import type { ProjectDocument } from "@/entities/project"

import { exportImages, requestBounds, type ExportRequest } from "./request"

const thumbnailSize = 320

type ThumbnailRequest = {
  id: string
  request: ExportRequest
  scale: number
}

export function* thumbnailRequests(document: ProjectDocument, ink: string): Generator<ThumbnailRequest> {
  const images = exportImages(document, { includeMemos: false }).reverse()
  for (const source of images) {
    const image = { ...source, opacity: 1 }
    const bounds = requestBounds([image], 0)
    if (!bounds || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)) continue

    const scale = Math.min(1, thumbnailSize / Math.max(bounds.width, bounds.height))
    const request = { bounds, images: [image], format: "png", quality: 1, ink } satisfies ExportRequest
    yield { id: image.id, request, scale }
  }
}
