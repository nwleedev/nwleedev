import { useEffect, useRef, useState } from "react"

import type { ProjectDocument } from "@/entities/project"

import { useReadArchive, useRestoreArchive } from "../archive-context"

type ImportState =
  | { status: "reading" | "invalid" | "unsupported-version" | "limit-exceeded"; name: string }
  | { status: "ready" | "saving" | "failed"; name: string; project: ProjectDocument }

export function useProjectImport() {
  const read = useReadArchive()
  const restore = useRestoreArchive()
  const request = useRef<AbortController | null>(null)
  const [state, setState] = useState<ImportState>()

  useEffect(() => () => request.current?.abort(), [])

  async function inspect(file: File) {
    request.current?.abort()
    const attempt = new AbortController()
    request.current = attempt
    setState({ status: "reading", name: file.name })
    try {
      const inspected = await read(file, attempt.signal)
      if (attempt.signal.aborted) return
      if ("issue" in inspected) {
        setState({ status: inspected.issue, name: file.name })
        return
      }
      setState({ status: "ready", name: file.name, project: inspected.project })
    } catch {
      if (!attempt.signal.aborted) setState({ status: "invalid", name: file.name })
    }
  }

  async function confirm() {
    if (!state || !("project" in state) || state.status === "saving") return
    setState({ ...state, status: "saving" })
    try {
      await restore(state.project)
    } catch {
      setState({ ...state, status: "failed" })
    }
  }

  function reset() {
    request.current?.abort()
    request.current = null
    setState(undefined)
  }

  const project = state && "project" in state ? state.project : undefined
  const firstAssetId = project?.placements[0]?.assetId
  const original = project?.assets.find(({ id }) => id === firstAssetId)?.original

  return {
    status: state?.status,
    filename: state?.name,
    hasProject: project !== undefined,
    original,
    inspect,
    confirm,
    reset,
  }
}
