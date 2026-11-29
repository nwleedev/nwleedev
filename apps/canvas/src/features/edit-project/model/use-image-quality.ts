import { useEffect, useRef, useState } from "react"

import type { Placement } from "@/entities/project"

import { useEditPlacement } from "../operations"

const previewDelay = 120

export function useImageQuality({ id, quality }: Pick<Placement, "id" | "quality">) {
  const { updateQuality } = useEditPlacement()
  const [draft, setDraft] = useState<number>()
  const [preview, setPreview] = useState<number>()
  const [failed, setFailed] = useState(false)
  const latestChange = useRef<symbol>(undefined)
  const value = draft ?? quality

  useEffect(() => {
    const timeout = setTimeout(() => setPreview(value), previewDelay)
    return () => clearTimeout(timeout)
  }, [value])

  function showQuality(next: number) {
    const change = Symbol()
    latestChange.current = change
    setDraft(next)
    setFailed(false)
    return change
  }

  async function saveQuality(next: number) {
    const change = showQuality(next)
    try {
      await updateQuality(id, next)
    } catch {
      if (latestChange.current === change) setFailed(true)
    } finally {
      if (latestChange.current === change) setDraft(undefined)
    }
  }

  return { value, preview, failed, showQuality, saveQuality }
}
