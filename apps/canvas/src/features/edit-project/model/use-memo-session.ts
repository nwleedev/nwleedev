import { createContext, useContext, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"

import { readMemoBodies, type MemoUpdate } from "@/entities/project"

import { mergeMemoUpdates, pendingMemoUpdates } from "./pending-memo-updates"

export function useMemoSession(savedUpdates: readonly MemoUpdate[]) {
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, string>>(() => new Map())
  const [pending] = useState(pendingMemoUpdates)
  const memoFlushes = useRef(new Map<string, () => Promise<void>>())
  const memoReaders = useRef(new Map<string, () => string>())
  const closing = useRef(new Set<Promise<void>>())
  useEffect(() => pending.acknowledge(savedUpdates), [pending, savedUpdates])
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
  const registerReader = useCallback((id: string, read: () => string) => {
    const readers = memoReaders.current
    readers.set(id, read)
    return () => {
      if (readers.get(id) === read) {
        readers.delete(id)
      }
    }
  }, [])
  const preserve = useCallback((id: string, value: string) => {
    setUnsaved((previous) => new Map(previous).set(id, value))
  }, [])

  const readLiveMemoBodies = useCallback((currentSavedUpdates: readonly MemoUpdate[]): Map<string, string> => {
    const merged = mergeMemoUpdates(currentSavedUpdates, pending.getSnapshot())
    const bodies = readMemoBodies(merged)
    for (const [id, read] of memoReaders.current) {
      bodies.set(id, read())
    }
    return bodies
  }, [pending])

  async function flushMemos() {
    await Promise.all([...closing.current, ...Array.from(memoFlushes.current.values(), (flush) => flush())])
    await pending.flush()
  }

  const session = useMemo(
    () => ({ pending, registerFlush, registerReader, preserve, trackClose }),
    [pending, registerFlush, registerReader, preserve, trackClose],
  )
  return { unsaved, session, flushMemos, readLiveMemoBodies }
}


export const MemoSessionContext = createContext<ReturnType<typeof useMemoSession>["session"] | null>(null)

export function useMemoInputSession() {
  const session = useContext(MemoSessionContext)
  if (!session) throw new Error("Missing memo input session")
  return session
}

type MemoUpdateScope = { only: string } | { except?: string }

const emptyUpdates: readonly MemoUpdate[] = []

function selectUpdates(updates: readonly MemoUpdate[], memoId: string | undefined, onlyMatch: boolean) {
  if (memoId === undefined) return updates
  const selected = updates.filter((update) => (update.memoId === memoId) === onlyMatch)
  if (!selected.length) return emptyUpdates
  if (selected.length === updates.length) return updates
  return selected
}

function scopedSnapshot(read: () => readonly MemoUpdate[], memoId: string | undefined, onlyMatch: boolean) {
  if (memoId === undefined) return read
  let previous: readonly MemoUpdate[] | undefined
  let selection = emptyUpdates
  return () => {
    const updates = read()
    if (updates === previous) return selection
    const next = selectUpdates(updates, memoId, onlyMatch)
    if (next.length !== selection.length || next.some((update, index) => update !== selection[index])) {
      selection = next
    }
    previous = updates
    return selection
  }
}

export function useMemoUpdates(savedUpdates: readonly MemoUpdate[], scope: MemoUpdateScope) {
  const { pending } = useMemoInputSession()
  const onlyMatch = "only" in scope
  const memoId = onlyMatch ? scope.only : scope.except
  const getSnapshot = useMemo(() => scopedSnapshot(pending.getSnapshot, memoId, onlyMatch), [pending, memoId, onlyMatch])
  const snapshot = useSyncExternalStore(pending.subscribe, getSnapshot)
  const saved = useMemo(() => selectUpdates(savedUpdates, memoId, onlyMatch), [savedUpdates, memoId, onlyMatch])
  return useMemo(() => mergeMemoUpdates(saved, snapshot), [saved, snapshot])
}
