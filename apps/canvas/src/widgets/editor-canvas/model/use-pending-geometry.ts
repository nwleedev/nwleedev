import { useState } from "react"

import { queueGeometry, settleGeometry, visibleGeometry, type PendingGeometry } from "./pending-geometry"

export function usePendingGeometry<Value>(revision: number) {
  const [pending, setPending] = useState<PendingGeometry<Value>>([])

  function commit(value: Value, save: () => Promise<number | false>) {
    const editId = Symbol()
    setPending((current) => queueGeometry(current, editId, value, revision))
    void save().then(
      (savedRevision) => setPending((current) => settleGeometry(current, editId, savedRevision)),
      () => setPending((current) => settleGeometry(current, editId, false)),
    )
  }

  return { visible: visibleGeometry(pending, revision), commit }
}
