import type { Asset, Memo, Placement } from "./records"

const cropTolerance = 1e-9

export type Size = Pick<Placement, "width" | "height">
export type Rect = Pick<Placement, "x" | "y"> & Size
export type PlacementResizeMode = "ratio" | "free" | "crop"

export type ChangedSize = { width: number; height?: number } | { width?: number; height: number }

export type PlacementGeometry =
  | ({ kind: "position" } & Pick<Placement, "x" | "y">)
  | ({ kind: "size"; dx?: number; dy?: number } & ChangedSize)
  | ({ kind: "crop"; crop: NonNullable<Placement["crop"]>; dx?: number; dy?: number } & Size)
  | { kind: "ratio"; keepRatio: boolean }
  | { kind: "restore"; size: Size }
  | PlacementDimensionChange

export type PlacementDimensionChange = {
  kind: "dimension"
  dimension: "width" | "height"
  value: number
  mode: PlacementResizeMode
}

export type StoredPlacementGeometry = Exclude<PlacementGeometry, PlacementDimensionChange>

export function validateSize({ width, height }: Size) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("Invalid size")
  }
}

export function validatePlacementGeometry(placement: Placement, asset: Asset) {
  validateSize(placement)
  const { x, y, crop, keepRatio } = placement
  if (!Number.isFinite(x) || !Number.isFinite(y) ||
      (keepRatio !== undefined && typeof keepRatio !== "boolean")) {
    throw new Error("Invalid placement geometry")
  }
  if (crop === undefined) return
  validateSize(crop)
  if (!Number.isFinite(crop.x) || !Number.isFinite(crop.y) || crop.x < 0 || crop.y < 0 ||
      crop.x + crop.width > asset.originalWidth + cropTolerance ||
      crop.y + crop.height > asset.originalHeight + cropTolerance) {
    throw new Error("Invalid source crop")
  }
}

export function resizePlacementAtWidth(placement: Size & Pick<Placement, "keepRatio">, width: number): Size {
  return resizePlacementDimension(placement, "width", width)
}

export function resizePlacementDimension(
  placement: Size & Pick<Placement, "keepRatio">,
  dimension: "width" | "height",
  value: number,
): Size {
  validateSize(placement)
  if ((dimension !== "width" && dimension !== "height") || !Number.isFinite(value) || value <= 0) {
    throw new Error("Invalid placement dimension")
  }

  const size = dimension === "width"
    ? { width: value, height: placement.keepRatio === false ? placement.height : (value / placement.width) * placement.height }
    : { width: placement.keepRatio === false ? placement.width : (value / placement.height) * placement.width, height: value }
  validateSize(size)
  return size
}

const memoTextInlinePadding = 12
const memoTextBlockPadding = 8

export function memoTextRect(box: Rect): Rect {
  return {
    x: box.x + memoTextInlinePadding,
    y: box.y + memoTextBlockPadding,
    width: Math.max(0, box.width - memoTextInlinePadding * 2),
    height: Math.max(0, box.height - memoTextBlockPadding * 2),
  }
}

export function attachedMemoRect(image: Rect, memo: Size & Pick<Memo, "side">): Rect {
  const { x, y, width, height } = image
  switch (memo.side) {
    case "top": return { x, y: y - memo.height, width, height: memo.height }
    case "right": return { x: x + width, y, width: memo.width, height }
    case "bottom": return { x, y: y + height, width, height: memo.height }
    case "left": return { x: x - memo.width, y, width: memo.width, height }
  }
}

export function applyPlacementGeometry(placement: Placement, change: StoredPlacementGeometry): Placement {
  if (change.kind === "position") return { ...placement, x: change.x, y: change.y }
  if (change.kind === "ratio") return { ...placement, keepRatio: change.keepRatio }
  if (change.kind === "restore") return { ...placement, ...change.size, crop: undefined }
  const frame = {
    x: placement.x + (change.dx ?? 0),
    y: placement.y + (change.dy ?? 0),
    width: change.width ?? placement.width,
    height: change.height ?? placement.height,
  }
  if (change.kind === "crop") return { ...placement, ...frame, crop: change.crop }
  return { ...placement, ...frame }
}

export function samePlacementGeometry(left: Placement, right: Placement) {
  const leftCrop = left.crop
  const rightCrop = right.crop
  const cropMatches = leftCrop === rightCrop || (
    leftCrop !== undefined && rightCrop !== undefined &&
    leftCrop.x === rightCrop.x && leftCrop.y === rightCrop.y &&
    leftCrop.width === rightCrop.width && leftCrop.height === rightCrop.height
  )
  return left.x === right.x && left.y === right.y && left.width === right.width &&
    left.height === right.height && left.keepRatio === right.keepRatio && cropMatches
}

export function resizeMemo(memo: Memo, size: ChangedSize): Memo {
  const resized = { ...memo, ...size }
  validateSize(resized)
  return resized
}
