import type {
  Asset,
  Placement,
  PlacementGeometry,
  PlacementResizeMode,
} from "@/entities/project"

export const minimumWidth = 1

type Dimension = "width" | "height"
type Change = Extract<PlacementGeometry, { kind: "dimension" | "restore" }>

export type SaveDimensions = (
  id: string,
  change: PlacementGeometry,
) => Promise<number | false | undefined | void>

export function useImageDimensions(
  placement: Placement,
  original: Asset,
  mode: PlacementResizeMode,
  save: SaveDimensions,
) {
  function saveChange(change: Change) {
    if ((change.kind === "dimension") && (change.value === placement[change.dimension])) return
    void save(placement.id, change).catch(() => undefined)
  }

  function saveDimension(dimension: Dimension, value: number) {
    saveChange({ kind: "dimension", dimension, value, mode })
  }

  function restore() {
    const originalSize = { width: original.originalWidth, height: original.originalHeight }
    saveChange({ kind: "restore", size: originalSize })
  }

  return { size: placement, saveDimension, restore }
}
