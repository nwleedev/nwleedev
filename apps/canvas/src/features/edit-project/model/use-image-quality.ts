import { maximumQuality, type Placement } from "@/entities/project"

import { useEditPlacement } from "../operations"
import { useNumericEdit } from "./use-numeric-edit"

const minimumQuality = 0

function isValidQuality(value: number): boolean {
  const inRange = (value >= minimumQuality) && (value <= maximumQuality)
  return Number.isInteger(value) && inRange
}

export function useImageQuality({ id, quality }: Pick<Placement, "id" | "quality">) {
  const { updateQuality } = useEditPlacement()
  const { value, failed, change, commit } = useNumericEdit(quality, (next) => updateQuality(id, next))

  function showQuality(next: number) {
    if (!isValidQuality(next)) return
    change(next)
  }

  async function saveQuality(next: number) {
    if (!isValidQuality(next)) return
    await commit(next)
  }

  return { value, preview: value, failed, showQuality, saveQuality }
}
