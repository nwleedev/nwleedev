export type PendingGeometry<T> = ReadonlyArray<{
  id: symbol
  value: T
  revision?: number
}>

function outstandingGeometry<T>(pending: PendingGeometry<T>, loadedRevision: number) {
  return pending.filter((item) => item.revision === undefined || item.revision > loadedRevision)
}

export function queueGeometry<T>(
  pending: PendingGeometry<T>,
  id: symbol,
  value: T,
  loadedRevision: number,
): PendingGeometry<T> {
  const active = outstandingGeometry(pending, loadedRevision)
  return [...active.filter((item) => item.id !== id), { id, value }]
}

export function settleGeometry<T>(
  pending: PendingGeometry<T>,
  id: symbol,
  revision: number | false,
): PendingGeometry<T> {
  if (revision === false) return pending.filter((item) => item.id !== id)
  return pending.map((item) => item.id === id ? { ...item, revision } : item)
}

export function visibleGeometry<T>(pending: PendingGeometry<T>, loadedRevision: number): T[] {
  return outstandingGeometry(pending, loadedRevision).map(({ value }) => value)
}
