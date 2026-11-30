import { useEffect, useRef, useState } from "react"

import type { ProjectDocument } from "@/entities/project"

import { usePreviewArchive, useReadArchive, useRestoreArchive, type ArchiveReadIssue } from "../archive-context"

type Preview = { image: Blob | null | undefined }

export type ImportIssue = ArchiveReadIssue | "invalid"

type ImportState =
  | { status: "reading"; name: string }
  | { status: "file-error"; name: string; issue: ImportIssue }
  | { status: "ready" | "saving" | "failed"; name: string; project: ProjectDocument; preview?: Preview }

export function useProjectImport() {
  const read = useReadArchive()
  const renderPreview = usePreviewArchive()
  const restore = useRestoreArchive()
  const request = useRef<AbortController | null>(null)
  const [state, setState] = useState<ImportState>()

  useEffect(() => () => request.current?.abort(), [])

  async function inspect(file: File) {
    request.current?.abort()
    const attempt = new AbortController()
    request.current = attempt
    setState({ status: "reading", name: file.name })
    const inspected = await read(file, attempt.signal).catch(() => ({ issue: "invalid" }) as const)
    if (attempt.signal.aborted) return
    if ("issue" in inspected) {
      setState({ status: "file-error", name: file.name, issue: inspected.issue })
      return
    }
    const project = inspected.project
    setState({ status: "ready", name: file.name, project })
    const image = await renderPreview(project, attempt.signal).catch(() => null)
    if (attempt.signal.aborted) return
    setState((current) => {
      if (!current || !("project" in current) || current.project !== project) return current
      return { ...current, preview: { image } }
    })
  }

  async function confirm() {
    if (!state || !("project" in state) || state.status === "saving") return
    setState((current) => {
      if (current?.status !== "ready" && current?.status !== "failed") return current
      if (current.project !== state.project) return current
      return { ...current, status: "saving" }
    })
    try {
      await restore(state.project)
    } catch {
      setState((current) => {
        if (current?.status !== "saving" || current.project !== state.project) return current
        return { ...current, status: "failed" }
      })
    }
  }

  function reset() {
    request.current?.abort()
    request.current = null
    setState(undefined)
  }

  const verified = state && "project" in state ? state : undefined

  return {
    status: state?.status,
    fileIssue: state?.status === "file-error" ? state.issue : undefined,
    filename: state?.name,
    hasProject: verified !== undefined,
    preview: verified?.preview,
    inspect,
    confirm,
    reset,
  }
}
