export type Asset = {
  id: string
  name?: string
  projectId: string
  mimeType: string
  originalWidth: number
  originalHeight: number
  original: Blob
}

export type SourceRect = { x: number; y: number; width: number; height: number }

export type Placement = {
  id: string
  projectId: string
  assetId: string
  updatedAt?: number
  x: number
  y: number
  width: number
  height: number
  keepRatio?: boolean
  crop?: SourceRect
  zIndex: number
  quality: number
  opacity?: number
}

export type Memo = {
  id: string
  placementId: string
  hidden?: boolean
  fontSize?: number
  side: "top" | "right" | "bottom" | "left"
  width: number
  height: number
  backgroundColor?: string
}

export type MemoUpdate = {
  memoId: string
  updateId: string
  payload: Uint8Array
}

export const minimumImageOpacity = 0
export const maximumImageOpacity = 100
export const defaultOpacity = maximumImageOpacity
export const defaultMemoBackgroundColor = "#FFFFFF"
export const defaultMemoFontSize = 16
export const minimumMemoFontSize = 12
export const maximumMemoFontSize = 48

export function validateMemoFontSize(size: number) {
  if (!Number.isInteger(size) || size < minimumMemoFontSize || size > maximumMemoFontSize) {
    throw new Error("Invalid memo font size")
  }
}

const initialPlacementInset = 24
const placementInsetSteps = 5
const initialMemoHeight = 72
const minimumMemoWidth = 120

export function placeOriginal(asset: Asset, previousOrder: number | undefined, quality: number): Placement {
  const zIndex = previousOrder === undefined ? 0 : previousOrder + 1
  const inset = initialPlacementInset + (zIndex % placementInsetSteps) * initialPlacementInset
  return {
    id: asset.id,
    projectId: asset.projectId,
    assetId: asset.id,
    x: inset,
    y: inset,
    width: asset.originalWidth,
    height: asset.originalHeight,
    zIndex,
    quality,
    opacity: defaultOpacity,
  }
}

export function attachMemo(id: string, placement: Placement): Memo {
  return {
    id,
    placementId: placement.id,
    side: "bottom",
    width: Math.max(minimumMemoWidth, placement.width),
    height: initialMemoHeight,
    backgroundColor: defaultMemoBackgroundColor,
  }
}

export function validateImageName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) throw new Error("Invalid image name")
  return trimmed
}
