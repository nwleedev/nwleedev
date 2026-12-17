import {
  applyPlacementDimension,
  applyPlacementGeometry,
  type Asset,
  type Placement,
  type PlacementGeometry,
  type PlacementResizeMode,
} from "@/entities/project"

import { usePendingGeometry } from "./use-pending-geometry"

export const minimumWidth = 1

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

export function useImageDimensions(
  placement: Placement,
  original: Asset,
  mode: PlacementResizeMode,
  save: SaveDimensions,
) {
  const { visible, commit } = usePendingGeometry<Change>()
  const size = visible.reduce((current, change) => projectChange(current, original, change), placement)

  function saveChange(change: Change) {
    if ((change.kind === "dimension") && (change.value === size[change.dimension])) return
    commit(change, () => save(placement.id, change))
  }

  function saveDimension(dimension: Dimension, value: number) {
    saveChange({ kind: "dimension", dimension, value, mode })
  }

  function restore() {
    const originalSize = { width: original.originalWidth, height: original.originalHeight }
    saveChange({ kind: "restore", size: originalSize })
  }

  return { size, saveDimension, restore }
}
