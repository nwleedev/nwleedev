import { useCallback, type PropsWithChildren } from "react"
import { useNavigate } from "react-router"

import type { ProjectDocument } from "@/entities/project"
import {
  ArchiveLimitExceeded, checkOriginalCount, PrepareArchiveContext, PreviewArchiveContext, ReadArchiveContext, RestoreArchiveContext,
} from "@/features/project-archive/composition"

import { renderProjectThumbnail } from "../export/render-project-thumbnail"
import { projects } from "../storage/browser-projects"
import { prepareArchive } from "./prepare-archive"
import { readProjectArchive, UnsupportedArchiveVersion } from "./read-project"

async function readArchive(file: File, signal: AbortSignal) {
  try {
    return { project: await readProjectArchive(file, signal) }
  } catch (error) {
    if (error instanceof UnsupportedArchiveVersion) return { issue: "unsupported-version" } as const
    if (error instanceof ArchiveLimitExceeded) return { issue: "limit-exceeded" } as const
    throw error
  }
}

export function ArchiveImportProvider({ children }: PropsWithChildren) {
  const navigate = useNavigate()
  const restore = useCallback(async (document: ProjectDocument) => {
    await projects.addDocument(document)
    await navigate(`/projects/${document.project.id}`)
  }, [navigate])

  return (
    <ReadArchiveContext value={readArchive}>
      <PreviewArchiveContext value={renderProjectThumbnail}>
        <RestoreArchiveContext value={restore}>{children}</RestoreArchiveContext>
      </PreviewArchiveContext>
    </ReadArchiveContext>
  )
}

type ArchiveDownloadProviderProps = { projectId: string }

export function ArchiveDownloadProvider({ children, projectId }: PropsWithChildren<ArchiveDownloadProviderProps>) {
  const prepare = useCallback(async () => {
    const document = await projects.readDocument(projectId)
    if (!document) throw new Error("Project not found")
    checkOriginalCount(document.assets.length)
    return { blob: await prepareArchive(document), title: document.project.title }
  }, [projectId])

  return <PrepareArchiveContext value={prepare}>{children}</PrepareArchiveContext>
}
