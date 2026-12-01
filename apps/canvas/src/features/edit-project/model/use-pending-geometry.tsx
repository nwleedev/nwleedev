import { createContext, use, useState, type ReactNode } from "react"

import { queueGeometry, settleGeometry, visibleGeometry, type PendingGeometry } from "./pending-geometry"

const LoadedRevision = createContext(0)

type GeometryRevisionProps = { revision: number; children: ReactNode }

export function GeometryRevision({ revision, children }: GeometryRevisionProps) {
  return <LoadedRevision value={revision}>{children}</LoadedRevision>
}

export function usePendingGeometry<Value>() {
  const [pending, setPending] = useState<PendingGeometry<Value>>([])
  const revision = pending.length ? use(LoadedRevision) : 0
  const visible = visibleGeometry(pending, revision)
  if (pending.length && !visible.length) setPending([])

  function commit(value: Value, save: () => Promise<number | false>) {
    const editId = Symbol()
    setPending((current) => queueGeometry(current, editId, value, revision))
    void save().then(
      (savedRevision) => setPending((current) => settleGeometry(current, editId, savedRevision)),
      () => setPending((current) => settleGeometry(current, editId, false)),
    )
  }

  return { visible, commit }
}
