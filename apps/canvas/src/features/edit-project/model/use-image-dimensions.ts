import { useState } from "react"

import { applyPlacementDimension, applyPlacementGeometry, type Asset, type Placement,
  type PlacementGeometry, type PlacementResizeMode } from "@/entities/project"

import { usePendingGeometry } from "./use-pending-geometry"

const fullScale = 100
export const minimumWidth = 1
export const ratioStep = 0.01
const defaultMaximumRatio = 250

type Dimension = "width" | "height"
type Change = Extract<PlacementGeometry, { kind: "dimension" | "restore" }>

export type SaveDimensions = (id: string, change: PlacementGeometry) => Promise<number | false>

function projectChange(placement: Placement, asset: Asset, change: Change) {
  try {
    return change.kind === "dimension"
      ? applyPlacementDimension(placement, asset, change)
      : applyPlacementGeometry(placement, change)
  } catch {
    return placement
  }
}

export function useImageDimensions(placement: Placement, original: Asset, mode: PlacementResizeMode, save: SaveDimensions) {
  const [draftRatio, setDraftRatio] = useState<number>()
  const { visible, commit } = usePendingGeometry<Change>()
  const confirmed = visible.reduce((current, change) => projectChange(current, original, change), placement)
  const percent = (width: number) => (width / original.originalWidth) * fullScale
  const minimumRatio = Math.floor(percent(minimumWidth) / ratioStep) * ratioStep
  const maximumRatio = Math.max(defaultMaximumRatio, (Math.ceil(percent(confirmed.width) / fullScale) + 1) * fullScale)

  function ratioChange(value: number): Change {
    const width = Math.max(minimumWidth, (value / fullScale) * original.originalWidth)
    return { kind: "dimension", dimension: "width", value: width, mode }
  }

  const size = draftRatio === undefined ? confirmed : projectChange(confirmed, original, ratioChange(draftRatio))

  function saveChange(change: Change) {
    if (change.kind === "dimension" && change.value === confirmed[change.dimension]) return
    commit(change, () => save(placement.id, change))
  }

  function saveRatio(value: number) {
    setDraftRatio(undefined)
    saveChange(ratioChange(value))
  }

  function saveDimension(dimension: Dimension, value: number) {
    saveChange({ kind: "dimension", dimension, value, mode })
  }

  function restore() {
    const size = { width: original.originalWidth, height: original.originalHeight }
    saveChange({ kind: "restore", size })
  }

  return { size, minimumRatio, maximumRatio, ratio: Math.max(minimumRatio, percent(size.width)),
    showRatio: setDraftRatio, saveRatio, saveDimension, restore }
}
