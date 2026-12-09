import { createContext, useContext } from "react"

import type { ProjectDocument } from "@/entities/project"

import type { ArchiveLimit } from "./model/limits"

export type ArchiveReadIssue = "unsupported-version" | ArchiveLimit

type ReadArchive = (file: File, signal: AbortSignal) => Promise<
  { project: ProjectDocument } | { issue: ArchiveReadIssue }
>
type PreviewArchive = (project: ProjectDocument, signal: AbortSignal) => Promise<Blob | undefined>
type RestoreArchive = (project: ProjectDocument) => Promise<void>
type PrepareArchive = () => Promise<{ blob: Blob; title: string }>

export const ReadArchiveContext = createContext<ReadArchive | null>(null)
export const PreviewArchiveContext = createContext<PreviewArchive | null>(null)
export const RestoreArchiveContext = createContext<RestoreArchive | null>(null)
export const PrepareArchiveContext = createContext<PrepareArchive | null>(null)

export function useReadArchive() {
  const read = useContext(ReadArchiveContext)
  if (!read) throw new Error("Project import requires a reader")
  return read
}

export function usePreviewArchive() {
  const preview = useContext(PreviewArchiveContext)
  if (!preview) throw new Error("Project import requires a preview renderer")
  return preview
}

export function useRestoreArchive() {
  const restore = useContext(RestoreArchiveContext)
  if (!restore) throw new Error("Project import requires a restore operation")
  return restore
}

export function usePrepareArchive() {
  const prepare = useContext(PrepareArchiveContext)
  if (!prepare) throw new Error("Project download requires an archive writer")
  return prepare
}
