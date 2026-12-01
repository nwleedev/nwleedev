import { createContext, use, useState } from "react"

import { queueGeometry, settleGeometry, visibleGeometry, type PendingGeometry } from "./pending-geometry"

export const LoadedGeometryRevision = createContext(0)

export function usePendingGeometry<Value>() {
  const [pending, setPending] = useState<PendingGeometry<Value>>([])
  const revision = pending.length ? use(LoadedGeometryRevision) : 0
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
