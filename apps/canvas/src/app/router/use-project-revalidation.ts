import { useEffect, useEffectEvent } from "react"
import { useRevalidator } from "react-router"

import type { ProjectChange } from "@/entities/project"

type Subscribe = (listener: (change: ProjectChange) => void) => () => void

export function useProjectRevalidation(subscribe: Subscribe, isNewer: (change: ProjectChange) => boolean) {
  const { revalidate } = useRevalidator()
  const receive = useEffectEvent((change: ProjectChange, pending: Map<string, number>) => {
    if (!isNewer(change)) return
    const { projectId, revision } = change
    const pendingRevision = pending.get(projectId)
    if (pendingRevision !== undefined && revision <= pendingRevision) return

    pending.set(projectId, revision)
    const clearPending = () => {
      if (pending.get(projectId) === revision) pending.delete(projectId)
    }
    void revalidate().then(clearPending, clearPending)
  })

  useEffect(() => {
    function refreshVisible() {
      if (document.visibilityState === "visible") void revalidate()
    }

    const pending = new Map<string, number>()
    const unsubscribe = subscribe((change) => receive(change, pending))
    document.addEventListener("visibilitychange", refreshVisible)
    refreshVisible()

    return () => {
      unsubscribe()
      document.removeEventListener("visibilitychange", refreshVisible)
    }
  }, [revalidate, subscribe])
}
