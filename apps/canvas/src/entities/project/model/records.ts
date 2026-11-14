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
  x: number
  y: number
  width: number
  height: number
  keepRatio?: boolean
  crop?: SourceRect
  zIndex: number
  quality: number
}

export type Memo = {
  id: string
  placementId: string
  hidden?: boolean
  side: "top" | "right" | "bottom" | "left"
  width: number
  height: number
}
