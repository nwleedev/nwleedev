import { createContext, useContext, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"

import type { MemoUpdate } from "@/entities/project"

import { mergeMemoUpdates, pendingMemoUpdates } from "./pending-memo-updates"

export function useMemoSession() {
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, string>>(() => new Map())
  const [pending] = useState(pendingMemoUpdates)
  const memoFlushes = useRef(new Map<string, () => Promise<void>>())
  const closing = useRef(new Set<Promise<void>>())
  const trackClose = useCallback((write: Promise<void>) => {
    const writes = closing.current
    writes.add(write)
    void write.then(() => writes.delete(write), () => writes.delete(write))
  }, [])
  const registerFlush = useCallback((id: string, flush: () => Promise<void>) => {
    const flushes = memoFlushes.current
    flushes.set(id, flush)
    return () => { flushes.delete(id) }
  }, [])
  const preserve = useCallback((id: string, value: string) => {
    setUnsaved((previous) => new Map(previous).set(id, value))
  }, [])

  async function flushMemos() {
    await Promise.all([...closing.current, ...Array.from(memoFlushes.current.values(), (flush) => flush())])
    await pending.flush()
  }

  const session = useMemo(() => ({ pending, registerFlush, preserve, trackClose }), [pending, registerFlush, preserve, trackClose])
  return { unsaved, session, flushMemos }
}


export const MemoSessionContext = createContext<ReturnType<typeof useMemoSession>["session"] | null>(null)

export function useMemoInputSession() {
  const session = useContext(MemoSessionContext)
  if (!session) throw new Error("Missing memo input session")
  return session
}

export function useMemoUpdates(savedUpdates: readonly MemoUpdate[]) {
  const { pending } = useMemoInputSession()
  const snapshot = useSyncExternalStore(pending.subscribe, pending.getSnapshot)
  useEffect(() => pending.acknowledge(savedUpdates), [pending, savedUpdates])
  return useMemo(() => mergeMemoUpdates(savedUpdates, snapshot), [savedUpdates, snapshot])
}
