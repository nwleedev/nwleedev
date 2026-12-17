import {
  defaultBorderStyle,
  memoSides,
  validateBorderStyle,
  validateMemoBackgroundColor,
  validateMemoFontSize,
  validateOpacity,
  validatePlacementTimestamp,
  type BorderStyle,
} from "@/entities/project"
import {
  legacyVersion,
  legacyVersionV2,
  type ArchiveVersion,
  type Manifest,
  type ManifestDetachedMemo,
  type ManifestGroup,
  type ManifestLegacyAttachedMemo,
  type ManifestPlacement,
} from "./manifest"

const validGroupLayouts = ["free", "horizontal", "vertical"] as const

function fields(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid manifest record")
  return value as Record<string, unknown>
}

function string(value: unknown) {
  if (typeof value !== "string") throw new Error("Invalid manifest text")
  return value
}

function number(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("Invalid manifest number")
  return value
}

function safeInteger(value: unknown) {
  const result = number(value)
  if (!Number.isSafeInteger(result)) throw new Error("Invalid manifest integer")
  return result
}

function positiveSafeInteger(value: unknown) {
  const result = safeInteger(value)
  if (result < 1) throw new Error("Invalid manifest order")
  return result
}

function timestamp(value: unknown) {
  const result = number(value)
  validatePlacementTimestamp(result)
  return result
}

function records(value: unknown) {
  if (!Array.isArray(value)) throw new Error("Invalid manifest collection")
  return value.map(fields)
}

function unique(values: readonly string[]) {
  if (new Set(values).size !== values.length) throw new Error("Duplicate manifest identifier")
}

function parseBorderStyle(value: unknown): BorderStyle {
  const record = fields(value)
  if (typeof record.enabled !== "boolean") throw new Error("Invalid border style")
  const border: BorderStyle = {
    enabled: record.enabled,
    width: number(record.width),
    color: string(record.color),
  }
  validateBorderStyle(border)
  return border
}

function parseGroupLayout(value: unknown) {
  if (value === undefined) return
  if (typeof value !== "string" || !validGroupLayouts.includes(value as (typeof validGroupLayouts)[number])) {
    throw new Error("Invalid group layout")
  }
}

function parseCrop(value: unknown) {
  if (value === undefined) return undefined
  const crop = fields(value)
  return {
    x: number(crop.x),
    y: number(crop.y),
    width: number(crop.width),
    height: number(crop.height),
  }
}

function comparePlacementsByZIndex(left: ManifestPlacement, right: ManifestPlacement) {
  if (left.zIndex !== right.zIndex) return left.zIndex - right.zIndex
  return left.id.localeCompare(right.id)
}

export class UnsupportedArchiveVersion extends Error {}

export function parseManifest(value: unknown, format: Manifest["format"], version: Manifest["version"]): Manifest {
  const root = fields(value)
  if (root.format !== format) throw new Error("Invalid project format")
  if (!Number.isSafeInteger(root.version)) throw new Error("Invalid project version")
  if (root.version !== version && root.version !== legacyVersion && root.version !== legacyVersionV2) {
    throw new UnsupportedArchiveVersion()
  }

  const sourceVersion = root.version as ArchiveVersion
  const assets = records(root.assets).map((asset) => ({
    id: string(asset.id),
    name: asset.name === undefined ? undefined : string(asset.name),
    mimeType: string(asset.mimeType),
    originalWidth: number(asset.originalWidth),
    originalHeight: number(asset.originalHeight),
  }))
  unique(assets.map(({ id }) => id))

  if (sourceVersion === version) {
    const groups: ManifestGroup[] = records(root.groups).map((group) => {
      const id = string(group.id)
      if (id.length === 0) throw new Error("Invalid image group")
      const order = positiveSafeInteger(group.order)
      const zIndex = safeInteger(group.zIndex)
      const label = group.label === undefined ? undefined : string(group.label)
      parseGroupLayout(group.layout)
      const border = group.border === undefined ? undefined : parseBorderStyle(group.border)
      return {
        id,
        order,
        zIndex,
        ...(label === undefined ? {} : { label }),
        ...(border === undefined ? {} : { border }),
      }
    })
    unique(groups.map(({ id }) => id))
    const groupIds = new Set(groups.map(({ id }) => id))

    const placements: ManifestPlacement[] = records(root.placements).map((placement) => {
      const { keepRatio } = placement
      if (keepRatio !== undefined && typeof keepRatio !== "boolean") throw new Error("Invalid ratio lock")
      const crop = parseCrop(placement.crop)
      const updatedAt = Object.hasOwn(placement, "updatedAt") ? timestamp(placement.updatedAt) : undefined
      const opacity = placement.opacity === undefined ? undefined : number(placement.opacity)
      if (opacity !== undefined) validateOpacity(opacity)
      const registrationOrder = placement.registrationOrder === undefined
        ? undefined
        : positiveSafeInteger(placement.registrationOrder)
      const label = placement.label === undefined ? undefined : string(placement.label)
      const border = placement.border === undefined ? undefined : parseBorderStyle(placement.border)
      const groupId = placement.groupId === undefined ? undefined : string(placement.groupId)
      if (groupId !== undefined && !groupIds.has(groupId)) throw new Error("Invalid placement group reference")

      return {
        id: string(placement.id),
        assetId: string(placement.assetId),
        x: number(placement.x),
        y: number(placement.y),
        width: number(placement.width),
        height: number(placement.height),
        zIndex: safeInteger(placement.zIndex),
        quality: number(placement.quality),
        ...(opacity === undefined ? {} : { opacity }),
        ...(keepRatio === undefined ? {} : { keepRatio }),
        ...(crop === undefined ? {} : { crop }),
        ...(updatedAt === undefined ? {} : { updatedAt }),
        ...(registrationOrder === undefined ? {} : { registrationOrder }),
        ...(label === undefined ? {} : { label }),
        ...(border === undefined ? {} : { border }),
        ...(groupId === undefined ? {} : { groupId }),
      }
    })
    unique(placements.map(({ id }) => id))

    const memos: ManifestDetachedMemo[] = records(root.memos).map((memo) => {
      const fontSize = memo.fontSize === undefined ? undefined : number(memo.fontSize)
      if (fontSize !== undefined) validateMemoFontSize(fontSize)
      const backgroundColor = memo.backgroundColor === undefined ? undefined : string(memo.backgroundColor)
      if (backgroundColor !== undefined) validateMemoBackgroundColor(backgroundColor)

      return {
        id: string(memo.id),
        x: number(memo.x),
        y: number(memo.y),
        zIndex: safeInteger(memo.zIndex),
        width: number(memo.width),
        height: number(memo.height),
        body: string(memo.body),
        ...(fontSize === undefined ? {} : { fontSize }),
        ...(backgroundColor === undefined ? {} : { backgroundColor }),
      }
    })
    unique(memos.map(({ id }) => id))

    return { format, version, sourceVersion, title: string(root.title), assets, placements, groups, memos }
  }

  const supportsV2Fields = sourceVersion === legacyVersionV2
  const rawPlacements: ManifestPlacement[] = records(root.placements).map((placement) => {
    const keepRatio = supportsV2Fields ? placement.keepRatio : undefined
    if (keepRatio !== undefined && typeof keepRatio !== "boolean") throw new Error("Invalid ratio lock")
    const crop = supportsV2Fields ? parseCrop(placement.crop) : undefined
    const updatedAt = Object.hasOwn(placement, "updatedAt") ? timestamp(placement.updatedAt) : undefined
    const opacity = placement.opacity === undefined ? undefined : number(placement.opacity)
    if (opacity !== undefined) validateOpacity(opacity)

    return {
      id: string(placement.id),
      assetId: string(placement.assetId),
      x: number(placement.x),
      y: number(placement.y),
      width: number(placement.width),
      height: number(placement.height),
      zIndex: safeInteger(placement.zIndex),
      quality: number(placement.quality),
      ...(opacity === undefined ? {} : { opacity }),
      ...(keepRatio === undefined ? {} : { keepRatio }),
      ...(crop === undefined ? {} : { crop }),
      ...(updatedAt === undefined ? {} : { updatedAt }),
    }
  })
  unique(rawPlacements.map(({ id }) => id))

  const orderById = new Map<string, number>()
  const sortedPlacements = [...rawPlacements].sort(comparePlacementsByZIndex)
  sortedPlacements.forEach((placement, index) => {
    orderById.set(placement.id, index + 1)
  })
  const placements: ManifestPlacement[] = rawPlacements.map((placement) => ({
    ...placement,
    registrationOrder: orderById.get(placement.id) ?? 1,
    border: { ...defaultBorderStyle },
  }))

  const memos: ManifestLegacyAttachedMemo[] = records(root.memos).map((memo) => {
    const side = memoSides.find((candidate) => candidate === memo.side)
    if (!side) throw new Error("Invalid memo side")
    const fontSize = memo.fontSize === undefined ? undefined : number(memo.fontSize)
    if (fontSize !== undefined) validateMemoFontSize(fontSize)
    const backgroundColor = memo.backgroundColor === undefined ? undefined : string(memo.backgroundColor)
    if (backgroundColor !== undefined) validateMemoBackgroundColor(backgroundColor)
    const { hidden } = memo
    if (hidden !== undefined && typeof hidden !== "boolean") throw new Error("Invalid memo visibility")

    return {
      id: string(memo.id),
      placementId: string(memo.placementId),
      width: number(memo.width),
      height: number(memo.height),
      body: string(memo.body),
      ...(backgroundColor === undefined ? {} : { backgroundColor }),
      ...(hidden === undefined ? {} : { hidden }),
      ...(fontSize === undefined ? {} : { fontSize }),
      side,
    }
  })
  unique(memos.map(({ id }) => id))
  unique(memos.map(({ placementId }) => placementId))

  return { format, version, sourceVersion, title: string(root.title), assets, placements, groups: [], memos }
}
