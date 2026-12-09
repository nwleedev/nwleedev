import { validatePlacementGeometry, validateSize } from "./geometry"
import type { ProjectDocument } from "./project"
import { maximumImageOpacity, minimumImageOpacity, validateMemoFontSize, type Asset, type MemoUpdate } from "./records"

const minimumQuality = 0
const memoBackgroundColorPattern = /^#[0-9a-f]{6}$/iu
export const maximumQuality = 100
export const memoSides = ["top", "right", "bottom", "left"] as const

export function validatePlacementTimestamp(timestamp: number) {
  if (!Number.isSafeInteger(timestamp) || timestamp < 0 || !Number.isFinite(new Date(timestamp).getTime())) {
    throw new Error("Invalid placement timestamp")
  }
}

export function validateQuality(quality: number) {
  if (!Number.isInteger(quality) || quality < minimumQuality || quality > maximumQuality) {
    throw new Error("Invalid placement quality")
  }
}

export function validateOpacity(opacity: number) {
  if (!Number.isInteger(opacity) || opacity < minimumImageOpacity || opacity > maximumImageOpacity) {
    throw new Error("Invalid image opacity")
  }
}

export function validateMemoBackgroundColor(color: string) {
  if (typeof color !== "string" || !memoBackgroundColorPattern.test(color)) {
    throw new Error("Invalid memo background color")
  }
}

export function validateDocument(document: ProjectDocument) {
  const { project, assets, placements, memos, memoUpdates } = document
  const originals = new Map(assets.map((asset) => [asset.id, asset]))
  const placementIds = new Set(placements.map(({ id }) => id))

  for (const asset of assets) validateAsset(asset, project.id)

  for (const placement of placements) {
    const asset = originals.get(placement.assetId)
    if (!asset || placement.projectId !== project.id) throw new Error("Invalid placement reference")
    validatePlacementGeometry(placement, asset)
    if (placement.updatedAt !== undefined) validatePlacementTimestamp(placement.updatedAt)
    if (!Number.isSafeInteger(placement.zIndex)) throw new Error("Invalid placement order")
    validateQuality(placement.quality)
    if (placement.opacity !== undefined) validateOpacity(placement.opacity)
  }

  for (const memo of memos) {
    if (
      !placementIds.has(memo.placementId) ||
      !memoSides.includes(memo.side) ||
      (memo.hidden !== undefined && typeof memo.hidden !== "boolean")
    ) throw new Error("Invalid memo")
    validateSize(memo)
    if (memo.fontSize !== undefined) validateMemoFontSize(memo.fontSize)
    if (memo.backgroundColor !== undefined) validateMemoBackgroundColor(memo.backgroundColor)
  }
  const memoIds = new Set(memos.map(({ id }) => id))
  for (const update of memoUpdates) {
    validateMemoUpdate(update)
    if (!memoIds.has(update.memoId)) throw new Error("Invalid memo update reference")
  }
}

export function validateAsset(asset: Asset, projectId: string) {
  if (
    asset.projectId !== projectId || !(asset.original instanceof Blob) ||
    !Number.isSafeInteger(asset.originalWidth) || asset.originalWidth <= 0 ||
    !Number.isSafeInteger(asset.originalHeight) || asset.originalHeight <= 0
  ) throw new Error("Invalid project asset")
}

export function validateMemoUpdate(update: MemoUpdate) {
  if (!(update.payload instanceof Uint8Array) || !update.payload.length || !update.updateId) {
    throw new Error("Invalid memo update")
  }
}
