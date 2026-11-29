import { useRef, useState } from "react"

export function useNumericEdit(saved: number, save: (value: number) => Promise<void>) {
  const [draft, setDraft] = useState<number>()
  const [failed, setFailed] = useState(false)
  const latest = useRef<symbol>(undefined)

  function change(value: number) {
    latest.current = Symbol()
    setDraft(value)
    setFailed(false)
  }

  async function commit(value: number) {
    change(value)
    const edit = latest.current
    try {
      await save(value)
    } catch {
      if (latest.current === edit) setFailed(true)
    } finally {
      if (latest.current === edit) setDraft(undefined)
    }
  }

  return { value: draft ?? saved, failed, change, commit }
}
