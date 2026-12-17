import { useCallback, useRef } from "react"

type DeferredRefresh = {
  promise: Promise<void>
  resolve: () => void
  reject: (reason?: unknown) => void
}

function createDeferredRefresh(): DeferredRefresh {
  let resolve!: () => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

export function useEditWrites(refresh: () => Promise<void>) {
  const tracked = useRef(new Set<Promise<unknown>>())
  const inFlightRefresh = useRef<Promise<void> | undefined>(undefined)
  const queuedRefresh = useRef<DeferredRefresh | undefined>(undefined)

  const scheduleRefresh = useCallback((): Promise<void> => {
    function runRefresh(): Promise<void> {
      try {
        return Promise.resolve(refresh())
      } catch (error) {
        return Promise.reject(error)
      }
    }

    function trackRefresh(current: Promise<void>) {
      inFlightRefresh.current = current
      const onSettled = () => {
        if (inFlightRefresh.current !== current) return
        const next = queuedRefresh.current
        if (next === undefined) {
          inFlightRefresh.current = undefined
          return
        }
        queuedRefresh.current = undefined
        const followUp = runRefresh()
        trackRefresh(followUp)
        followUp.then(next.resolve, next.reject)
      }
      current.then(onSettled, onSettled)
    }

    if (inFlightRefresh.current !== undefined) {
      queuedRefresh.current ??= createDeferredRefresh()
      return queuedRefresh.current.promise
    }

    const initial = runRefresh()
    trackRefresh(initial)
    return initial
  }, [refresh])

  const commit = useCallback(async <Result>(operation: Promise<Result>) => {
    const result = await operation
    await scheduleRefresh()
    return result
  }, [scheduleRefresh])

  const commitTracked = useCallback(<Result>(key: string, operation: Promise<Result>) => {
    void key
    const writes = tracked.current
    const write = commit(operation)
    const release = () => {
      writes.delete(write)
    }
    write.then(release, release)
    writes.add(write)
    return write
  }, [commit])

  const waitForWrites = useCallback(async () => {
    let remaining = true
    while (remaining) {
      const pending: Promise<unknown>[] = [...tracked.current]
      const active = inFlightRefresh.current
      const queued = queuedRefresh.current?.promise
      if (active !== undefined) pending.push(active)
      if (queued !== undefined) pending.push(queued)
      if (pending.length === 0) {
        remaining = false
      } else {
        await Promise.all(pending)
      }
    }
  }, [])

  return { commit, commitTracked, waitForWrites }
}
