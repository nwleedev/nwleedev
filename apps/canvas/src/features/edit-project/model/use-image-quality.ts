import { useEffect, useEffectEvent, useRef, useState } from "react"

import type { Placement } from "@/entities/project"

import { useEditPlacement } from "../operations"
import { useNumericEdit } from "./use-numeric-edit"

const previewInterval = 120

export function useImageQuality({ id, quality }: Pick<Placement, "id" | "quality">) {
  const { updateQuality } = useEditPlacement()
  const [preview, setPreview] = useState(quality)
  const lastPreviewAt = useRef(Number.NEGATIVE_INFINITY)
  const { value, failed, change, commit } = useNumericEdit(quality, (next) => updateQuality(id, next))
  const previewPending = preview !== value

  const updatePreview = useEffectEvent(() => {
    lastPreviewAt.current = performance.now()
    setPreview(value)
  })

  useEffect(() => {
    if (!previewPending) return

    const elapsed = performance.now() - lastPreviewAt.current
    const delay = Math.max(0, previewInterval - elapsed)
    const timeout = setTimeout(() => updatePreview(), delay)
    return () => clearTimeout(timeout)
  }, [preview, previewPending])

  return { value, preview, failed, showQuality: change, saveQuality: commit }
}
