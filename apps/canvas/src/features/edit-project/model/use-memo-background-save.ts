import { useRef, useState } from "react"

import { useEditMemo } from "../operations"

type ColorWrite = { value: string }

export function useMemoBackgroundSave(memoId: string, savedColor: string) {
  const { updateMemoBackgroundColor } = useEditMemo()
  const [failed, setFailed] = useState(false)
  const pending = useRef<ColorWrite>(undefined)

  async function save(value: string) {
    setFailed(false)
    if (value === pending.current?.value) return
    if (pending.current === undefined && value === savedColor.toUpperCase()) return

    const write = { value }
    pending.current = write
    try {
      await updateMemoBackgroundColor(memoId, value)
    } catch {
      if (pending.current === write) setFailed(true)
    } finally {
      if (pending.current === write) pending.current = undefined
    }
  }

  return { failed, save }
}
