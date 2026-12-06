import { useCallback, type PropsWithChildren } from "react"

import { checkOriginalCount, PrepareArchiveContext } from "@/features/project-archive/composition"

import { projects } from "../storage/browser-projects"
import { prepareArchive } from "./prepare-archive"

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
