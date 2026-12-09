import type { Asset, Placement } from "./records"
import { cropSourceAtFrame, cropToDimension } from "./crop"
import { resizePlacementDimension, type PlacementDimensionChange } from "./geometry"

export function applyPlacementDimension(placement: Placement, asset: Asset, change: PlacementDimensionChange): Placement {
  if (change.mode === "crop") {
    if (change.value >= placement[change.dimension]) return placement
    const frame = { x: 0, y: 0, width: placement.width, height: placement.height }
    const source = cropSourceAtFrame(frame, asset, placement.crop)
    const cropped = cropToDimension(frame, source, change.dimension, change.value)
    return { ...placement, width: cropped.frame.width, height: cropped.frame.height, crop: cropped.source }
  }

  const keepRatio = change.mode === "ratio"
  const size = resizePlacementDimension({ ...placement, keepRatio }, change.dimension, change.value)
  return { ...placement, ...size, keepRatio }
}
