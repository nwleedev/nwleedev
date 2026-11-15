import { useCallback, useRef } from "react"

export function useEditWrites(refresh: () => Promise<void>) {
  const tracked = useRef(new Map<string, Promise<unknown>>())
  const commit = useCallback(async <Result>(operation: Promise<Result>) => {
    const result = await operation
    await refresh()
    return result
  }, [refresh])

  const commitTracked = useCallback(<Result>(key: string, operation: Promise<Result>) => {
    const writes = tracked.current
    const write = commit(operation)
    writes.set(key, write)
    return write.finally(() => {
      if (writes.get(key) === write) writes.delete(key)
    })
  }, [commit])

  const waitForWrites = useCallback(async () => {
    await Promise.all(tracked.current.values())
  }, [])

  return { commit, commitTracked, waitForWrites }
}
