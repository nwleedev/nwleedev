import { useEffect, useState } from "react"

import type { Placement } from "@/entities/project"

import { useEditPlacement } from "../operations"
import { useNumericEdit } from "./use-numeric-edit"

const previewDelay = 120

export function useImageQuality({ id, quality }: Pick<Placement, "id" | "quality">) {
  const { updateQuality } = useEditPlacement()
  const [preview, setPreview] = useState<number>()
  const { value, failed, change, commit } = useNumericEdit(quality, (next) => updateQuality(id, next))

  useEffect(() => {
    const timeout = setTimeout(() => setPreview(value), previewDelay)
    return () => clearTimeout(timeout)
  }, [value])

  return { value, preview, failed, showQuality: change, saveQuality: commit }
}
