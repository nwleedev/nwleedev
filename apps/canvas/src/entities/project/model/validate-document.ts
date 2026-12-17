import { validatePlacementGeometry, validateSize } from "./geometry"
import type { ProjectDocument } from "./project"
import {
  maximumBorderWidth, maximumImageOpacity, minimumBorderWidth, minimumImageOpacity,
  validateMemoFontSize, type Asset, type BorderStyle, type ImageGroup, type MemoUpdate,
} from "./records"

const minimumQuality = 0
const hexColorPattern = /^#[0-9a-f]{6}$/iu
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
  if (typeof color !== "string" || !hexColorPattern.test(color)) {
    throw new Error("Invalid memo background color")
  }
}

export function validateBorderStyle(border: BorderStyle) {
  if (
    typeof border.enabled !== "boolean" ||
    !Number.isInteger(border.width) ||
    border.width < minimumBorderWidth ||
    border.width > maximumBorderWidth ||
    typeof border.color !== "string" ||
    !hexColorPattern.test(border.color)
  ) {
    throw new Error("Invalid border style")
  }
}

export function validateGroup(group: ImageGroup, projectId: string) {
  if (
    group.projectId !== projectId ||
    !group.id ||
    !Number.isSafeInteger(group.order) ||
    group.order < 1 ||
    !Number.isSafeInteger(group.zIndex) ||
    (group.label !== undefined && typeof group.label !== "string")
  ) {
    throw new Error("Invalid image group")
  }
  if (group.border !== undefined) validateBorderStyle(group.border)
}

export function validateDocument(document: ProjectDocument) {
  const { project, assets, placements, memos, memoUpdates } = document
  const groups = document.groups ?? []
  const originals = new Map(assets.map((asset) => [asset.id, asset]))
  const placementIds = new Set(placements.map(({ id }) => id))
  const groupIds = new Set<string>()

  for (const asset of assets) validateAsset(asset, project.id)

  for (const group of groups) {
    validateGroup(group, project.id)
    if (groupIds.has(group.id)) throw new Error("Duplicate image group")
    groupIds.add(group.id)
  }

  for (const placement of placements) {
    const asset = originals.get(placement.assetId)
    if (!asset || placement.projectId !== project.id) throw new Error("Invalid placement reference")
    validatePlacementGeometry(placement, asset)
    if (placement.updatedAt !== undefined) validatePlacementTimestamp(placement.updatedAt)
    if (!Number.isSafeInteger(placement.zIndex)) throw new Error("Invalid placement order")
    if (
      placement.registrationOrder !== undefined &&
      (!Number.isSafeInteger(placement.registrationOrder) || placement.registrationOrder < 1)
    ) {
      throw new Error("Invalid placement registration order")
    }
    if (placement.label !== undefined && typeof placement.label !== "string") {
      throw new Error("Invalid placement label")
    }
    if (placement.border !== undefined) validateBorderStyle(placement.border)
    if (placement.groupId !== undefined && !groupIds.has(placement.groupId)) {
      throw new Error("Invalid placement group reference")
    }
    validateQuality(placement.quality)
    if (placement.opacity !== undefined) validateOpacity(placement.opacity)
  }

  for (const memo of memos) {
    const isDetached = memo.x !== undefined || memo.y !== undefined || memo.placementId === undefined
    if (isDetached) {
      if (
        (memo.projectId !== undefined && memo.projectId !== project.id) ||
        typeof memo.x !== "number" || !Number.isFinite(memo.x) ||
        typeof memo.y !== "number" || !Number.isFinite(memo.y) ||
        (memo.zIndex !== undefined && !Number.isSafeInteger(memo.zIndex))
      ) {
        throw new Error("Invalid memo")
      }
    } else if (
      !memo.placementId ||
      !placementIds.has(memo.placementId) ||
      !memo.side ||
      !memoSides.includes(memo.side) ||
      (memo.hidden !== undefined && typeof memo.hidden !== "boolean")
    ) {
      throw new Error("Invalid memo")
    }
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
