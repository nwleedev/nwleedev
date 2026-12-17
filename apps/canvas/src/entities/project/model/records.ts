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

export type BorderStyle = {
  enabled: boolean
  width: number
  color: string
}

export type GroupLayoutDirection = "horizontal" | "vertical"

export type ImageGroup = {
  id: string
  projectId: string
  order: number
  label?: string
  border?: BorderStyle
  zIndex: number
}

export type Placement = {
  id: string
  projectId: string
  assetId: string
  updatedAt?: number
  registrationOrder?: number
  label?: string
  border?: BorderStyle
  groupId?: string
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

export type MemoSide = "top" | "right" | "bottom" | "left"

export type Memo = {
  id: string
  projectId?: string
  placementId?: string
  hidden?: boolean
  fontSize?: number
  side?: MemoSide
  x?: number
  y?: number
  zIndex?: number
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
export const minimumBorderWidth = 1
export const maximumBorderWidth = 10
export const defaultBorderColor = "#000000"
export const defaultBorderStyle: BorderStyle = {
  enabled: true,
  width: minimumBorderWidth,
  color: defaultBorderColor,
}

export function validateMemoFontSize(size: number) {
  if (!Number.isInteger(size) || size < minimumMemoFontSize || size > maximumMemoFontSize) {
    throw new Error("Invalid memo font size")
  }
}

const initialPlacementInset = 24
const placementInsetSteps = 5
const initialMemoHeight = 160
const initialMemoWidth = 220
const minimumMemoWidth = 120
const legacyInitialMemoHeight = 72

export function placeOriginal(
  asset: Asset,
  previousOrder: number | undefined,
  quality: number,
  registrationOrder?: number,
): Placement {
  const zIndex = previousOrder === undefined ? 0 : previousOrder + 1
  const inset = initialPlacementInset + (zIndex % placementInsetSteps) * initialPlacementInset
  return {
    id: asset.id,
    projectId: asset.projectId,
    assetId: asset.id,
    registrationOrder: registrationOrder ?? zIndex + 1,
    border: { ...defaultBorderStyle },
    x: inset,
    y: inset,
    width: asset.originalWidth,
    height: asset.originalHeight,
    zIndex,
    quality,
    opacity: defaultOpacity,
  }
}

export function createDetachedMemo(
  id: string,
  projectId: string,
  position: { x: number; y: number },
  zIndex: number,
): Memo {
  return {
    id,
    projectId,
    x: position.x,
    y: position.y,
    zIndex,
    width: initialMemoWidth,
    height: initialMemoHeight,
    fontSize: defaultMemoFontSize,
    backgroundColor: defaultMemoBackgroundColor,
  }
}

export function attachMemo(id: string, placement: Placement): Memo {
  return {
    id,
    projectId: placement.projectId,
    placementId: placement.id,
    side: "bottom",
    x: placement.x,
    y: placement.y + placement.height,
    zIndex: placement.zIndex,
    width: Math.max(minimumMemoWidth, placement.width),
    height: legacyInitialMemoHeight,
    backgroundColor: defaultMemoBackgroundColor,
  }
}
