export type PendingGeometry<T> = ReadonlyArray<{
  id: symbol
  value: T
  revision?: number
}>

function outstandingGeometry<T>(pending: PendingGeometry<T>, loadedRevision: number) {
  // 더 최근에 확정한 편집 버전을 읽었다면 앞서 확정한 편집도 이미 반영되어 있다.
  for (let index = pending.length - 1; index >= 0; index -= 1) {
    const revision = pending[index].revision
    if (revision !== undefined && revision <= loadedRevision) return pending.slice(index + 1)
  }
  return pending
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
