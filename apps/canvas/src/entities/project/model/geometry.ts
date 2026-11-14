import type { Asset, Memo, Placement } from "./records"

const cropTolerance = 1e-9

export type Size = Pick<Placement, "width" | "height">
export type Rect = Pick<Placement, "x" | "y"> & Size

export type PlacementGeometry =
  | ({ kind: "position" } & Pick<Placement, "x" | "y">)
  | ({ kind: "size" } & Size)
  | ({ kind: "crop"; crop: NonNullable<Placement["crop"]> } & Rect)
  | { kind: "ratio"; keepRatio: boolean }
  | { kind: "restore"; size: Size }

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

export function imageSizeAtWidth(original: Pick<Asset, "originalWidth" | "originalHeight">, requestedWidth: number): Size {
  if (!Number.isFinite(requestedWidth) || requestedWidth <= 0) throw new Error("Invalid image width")
  const width = Math.min(requestedWidth, original.originalWidth)
  const height = (width / original.originalWidth) * original.originalHeight
  const size = { width, height }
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

export function applyPlacementGeometry(placement: Placement, change: PlacementGeometry): Placement {
  if (change.kind === "position") return { ...placement, x: change.x, y: change.y }
  if (change.kind === "ratio") return { ...placement, keepRatio: change.keepRatio }
  if (change.kind === "restore") return { ...placement, ...change.size, crop: undefined }
  if (change.kind === "crop") {
    const { x, y, width, height, crop } = change
    return { ...placement, x, y, width, height, crop }
  }
  return { ...placement, width: change.width, height: change.height }
}

export function resizeMemo(memo: Memo, size: Size): Memo {
  validateSize(size)
  return { ...memo, width: size.width, height: size.height }
}
