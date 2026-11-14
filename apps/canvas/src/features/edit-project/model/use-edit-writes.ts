import { useCallback, useRef } from "react"

export function useEditWrites(refresh: () => Promise<void>) {
  const tracked = useRef(new Map<string, Promise<void>>())
  const commit = useCallback(async (operation: Promise<unknown>) => {
    await operation
    await refresh()
  }, [refresh])

  const commitTracked = useCallback((key: string, operation: Promise<unknown>) => {
    const writes = tracked.current
    const write = commit(operation)
    writes.set(key, write)
    return write.then(() => {
      if (writes.get(key) === write) writes.delete(key)
    })
  }, [commit])

  const waitForWrites = useCallback(async () => {
    await Promise.all(tracked.current.values())
  }, [])

  return { commit, commitTracked, waitForWrites }
}
