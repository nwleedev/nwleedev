import { useEffect, useRef, useState } from "react"

import type { ProjectDocument } from "@/entities/project"

import { usePreviewArchive, useReadArchive, useRestoreArchive, type ArchiveReadIssue } from "../archive-context"

export type ImportIssue = ArchiveReadIssue | "invalid"

type ImportState =
  | { status: "reading" | "preparing-preview"; name: string }
  | { status: "file-error"; name: string; issue: ImportIssue }
  | { status: "ready" | "saving" | "failed"; name: string; project: ProjectDocument; preview: Blob | null | undefined }

export function useProjectImport() {
  const read = useReadArchive()
  const renderPreview = usePreviewArchive()
  const restore = useRestoreArchive()
  const request = useRef<AbortController | null>(null)
  const [state, setState] = useState<ImportState>()
  const verified = state && "project" in state ? state : undefined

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
    setState({ status: "preparing-preview", name: file.name })
    const preview = await renderPreview(project, attempt.signal).catch(() => null)
    if (attempt.signal.aborted) return
    setState({ status: "ready", name: file.name, project, preview })
  }

  async function confirm() {
    if (!verified || verified.status === "saving") return
    const project = verified.project
    setState((current) => {
      if (current?.status !== "ready" && current?.status !== "failed") return current
      if (current.project !== project) return current
      return { ...current, status: "saving" }
    })
    try {
      await restore(project)
    } catch {
      setState((current) => {
        if (current?.status !== "saving" || current.project !== project) return current
        return { ...current, status: "failed" }
      })
    }
  }

  function reset() {
    request.current?.abort()
    request.current = null
    setState(undefined)
  }

  return {
    status: state?.status,
    fileIssue: state?.status === "file-error" ? state.issue : undefined,
    filename: state?.name,
    canConfirm: verified !== undefined,
    canDismissOutside: state?.status === "file-error" || (verified !== undefined && verified.status !== "saving"),
    preview: verified?.preview,
    inspect,
    confirm,
    reset,
  }
}
