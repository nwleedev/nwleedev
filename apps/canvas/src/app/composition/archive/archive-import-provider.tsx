import type { PropsWithChildren } from "react"

import type { ProjectDocument } from "@/entities/project"
import {
  ArchiveLimitExceeded, PreviewArchiveContext, ReadArchiveContext, RestoreArchiveContext,
} from "@/features/project-archive/composition"

import { projects } from "../storage/browser-projects"

async function readArchive(file: File, signal: AbortSignal) {
  const { readProjectArchive, UnsupportedArchiveVersion } = await import("./read-project")
  signal.throwIfAborted()
  try {
    return { project: await readProjectArchive(file, signal) }
  } catch (error) {
    if (error instanceof UnsupportedArchiveVersion) return { issue: "unsupported-version" } as const
    if (error instanceof ArchiveLimitExceeded) return { issue: error.limit }
    throw error
  }
}

async function previewArchive(project: ProjectDocument, signal: AbortSignal) {
  const { renderProjectThumbnail } = await import("../export/render-project-thumbnail")
  return renderProjectThumbnail(project, signal)
}

export function ArchiveImportProvider({ children }: PropsWithChildren) {
  return (
    <ReadArchiveContext value={readArchive}>
      <PreviewArchiveContext value={previewArchive}>
        <RestoreArchiveContext value={projects.addDocument}>{children}</RestoreArchiveContext>
      </PreviewArchiveContext>
    </ReadArchiveContext>
  )
}
