import type { Asset, Memo, Placement } from "./model/records"

export { attachMemo, defaultMemoBackgroundColor, defaultMemoFontSize, defaultOpacity, maximumImageOpacity, maximumMemoFontSize, minimumImageOpacity, minimumMemoFontSize, placeOriginal, validateImageName, validateMemoFontSize } from "./model/records"
export type { Asset, Memo, Placement } from "./model/records"
export { applyPlacementGeometry, attachedMemoRect, resizePlacementAtWidth, resizePlacementDimension, memoTextRect, resizeMemo, validatePlacementGeometry, validateSize } from "./model/geometry"
export type { ChangedSize, PlacementDimensionChange, PlacementGeometry, PlacementResizeMode, Rect, Size, StoredPlacementGeometry } from "./model/geometry"
export { applyPlacementDimension } from "./model/dimension-edit"
export { createMemoText, readMemoBodies } from "./model/memo-text"

export type Project = {
  id: string
  title: string
  createdAt?: number
  updatedAt: number
  revision: number
}

export type ListProjects = () => Promise<readonly Project[]>
export type ReadProject = (id: string) => Promise<Project | undefined>
export type CreateProject = () => Promise<Project>

export type MemoUpdate = {
  memoId: string
  updateId: string
  payload: Uint8Array
}

export type ProjectChange = {
  projectId: string
  revision: number
}

export type ProjectDocument = {
  project: Project
  assets: readonly Asset[]
  placements: readonly Placement[]
  memos: readonly Memo[]
  memoUpdates: readonly MemoUpdate[]
}

export { cropCorner, cropEdge, cropSourceAtFrame, cropToDimension, initialCrop } from "./model/crop"
export { maximumQuality, memoSides, validateAsset, validateDocument, validateMemoBackgroundColor, validateMemoUpdate, validateOpacity, validatePlacementTimestamp, validateQuality } from "./model/validate-document"

export { recordProjectEdit, validateProject } from "./model/project"
export { sortProjects, type ProjectSortOrder } from "./model/sort"
