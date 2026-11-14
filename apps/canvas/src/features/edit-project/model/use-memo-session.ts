import { createContext, useContext, useCallback, useRef, useState } from "react"

export function useMemoSession() {
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, string>>(() => new Map())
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
  }

  return { unsaved, registerFlush, preserve, flushMemos, trackClose }
}


export const MemoSessionContext = createContext<Pick<ReturnType<typeof useMemoSession>, "preserve" | "registerFlush" | "trackClose"> | null>(null)

export function useMemoInputSession() {
  const session = useContext(MemoSessionContext)
  if (!session) throw new Error("Missing memo input session")
  return session
}
