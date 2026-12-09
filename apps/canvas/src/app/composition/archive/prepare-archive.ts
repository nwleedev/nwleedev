import type { ProjectDocument } from "@/entities/project"
import { ArchiveLimitExceeded } from "@/features/project-archive/composition"
import { requestWorker } from "@/shared/worker"

import ArchiveWorker from "./archive-worker?worker&inline"

export function prepareArchive(document: ProjectDocument) {
  return requestWorker(() => new ArchiveWorker(), document, (value) => {
    if (value instanceof Blob) return value
    if (!value || typeof value !== "object") return
    if (!("limit" in value)) return
    switch (value.limit) {
      case "zip-size":
      case "extracted-size":
      case "original-count":
      case "original-pixels":
        throw new ArchiveLimitExceeded(value.limit)
    }
  })
}
