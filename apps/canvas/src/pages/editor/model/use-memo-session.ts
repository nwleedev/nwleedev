import { useCallback, useRef, useState } from "react"

export function useMemoSession() {
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, string>>(() => new Map())
  const memoFlushes = useRef(new Map<string, () => Promise<void>>())
  const registerFlush = useCallback((id: string, flush: () => Promise<void>) => {
    const flushes = memoFlushes.current
    flushes.set(id, flush)
    return () => { flushes.delete(id) }
  }, [])
  const preserve = useCallback((id: string, value: string) => {
    setUnsaved((previous) => new Map(previous).set(id, value))
  }, [])

  async function flushMemos() {
    await Promise.all(Array.from(memoFlushes.current.values(), (flush) => flush()))
  }

  return { unsaved, registerFlush, preserve, flushMemos }
}
