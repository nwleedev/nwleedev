import type { ProjectDocument } from "@/entities/project"
import { ArchiveLimitExceeded } from "@/features/project-archive/composition"
import { respondToWorkerRequest } from "@/shared/worker"

import { writeProject } from "./write-project"

respondToWorkerRequest(async (document: ProjectDocument) => {
  try {
    return await writeProject(document)
  } catch (error) {
    if (error instanceof ArchiveLimitExceeded) return { limit: error.limit }
    throw error
  }
})
