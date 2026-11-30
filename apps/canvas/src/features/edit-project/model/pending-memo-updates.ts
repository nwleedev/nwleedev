import type { MemoUpdate } from "@/entities/project"

type Save = (update: MemoUpdate) => Promise<void>
type Entry = { update: MemoUpdate; saved: boolean }
type Queue = { entries: Map<string, Entry>; persist: Save; write?: Promise<void> }

const empty: readonly MemoUpdate[] = []

export function pendingMemoUpdates() {
  const queues = new Map<string, Queue>()
  const listeners = new Set<() => void>()
  let snapshot = empty

  function publish() {
    snapshot = Array.from(queues.values()).flatMap(({ entries }) => Array.from(entries.values(), ({ update }) => update))
    listeners.forEach((listener) => listener())
  }

  async function drain(queue: Queue) {
    for (const entry of queue.entries.values()) {
      if (entry.saved) continue
      await queue.persist(entry.update)
      entry.saved = true
    }
  }

  function write(memoId: string, queue: Queue) {
    queue.write ??= drain(queue).finally(() => {
      queue.write = undefined
      if (!queue.entries.size) queues.delete(memoId)
    })
    return queue.write
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    acknowledge(updates: readonly MemoUpdate[]) {
      if (!queues.size) return
      let changed = false
      for (const { memoId, updateId } of updates) {
        const queue = queues.get(memoId)
        if (!queue?.entries.delete(updateId)) continue
        changed = true
        if (!queue.write && !queue.entries.size) queues.delete(memoId)
      }
      if (changed) publish()
    },
    save(update: MemoUpdate, persist: Save) {
      const { memoId, updateId } = update
      const queue: Queue = queues.get(memoId) ?? { entries: new Map(), persist }
      queues.set(memoId, queue)
      if (!queue.entries.has(updateId)) {
        queue.entries.set(updateId, { update, saved: false })
        publish()
      }
      return write(memoId, queue)
    },
    async flush() {
      await Promise.all(Array.from(queues, ([memoId, queue]) => write(memoId, queue)))
    },
  }
}

export function mergeMemoUpdates(saved: readonly MemoUpdate[], pending: readonly MemoUpdate[]) {
  if (!pending.length) return saved
  const loaded = new Map<string, Set<string>>()
  for (const { memoId, updateId } of saved) {
    const ids = loaded.get(memoId) ?? new Set<string>()
    ids.add(updateId)
    loaded.set(memoId, ids)
  }
  const outstanding = pending.filter(({ memoId, updateId }) => !loaded.get(memoId)?.has(updateId))
  return outstanding.length ? [...saved, ...outstanding] : saved
}
