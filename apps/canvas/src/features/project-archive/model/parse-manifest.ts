import { memoSides, validateMemoBackgroundColor, validateMemoFontSize, validateOpacity, validatePlacementTimestamp } from "@/entities/project"
import { legacyVersion, type Manifest } from "./manifest"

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

export class UnsupportedArchiveVersion extends Error {}

export function parseManifest(value: unknown, format: Manifest["format"], version: Manifest["version"]): Manifest {
  const root = fields(value)
  if (root.format !== format) throw new Error("Invalid project format")
  if (!Number.isSafeInteger(root.version)) throw new Error("Invalid project version")
  if (root.version !== version && root.version !== legacyVersion) throw new UnsupportedArchiveVersion()

  const assets = records(root.assets).map((asset) => ({
    id: string(asset.id),
    name: asset.name === undefined ? undefined : string(asset.name),
    mimeType: string(asset.mimeType),
    originalWidth: number(asset.originalWidth),
    originalHeight: number(asset.originalHeight),
  }))
  const placements = records(root.placements).map((placement) => {
    const keepRatio = root.version === version ? placement.keepRatio : undefined
    if (keepRatio !== undefined && typeof keepRatio !== "boolean") throw new Error("Invalid ratio lock")
    const crop = root.version === version && placement.crop !== undefined ? fields(placement.crop) : undefined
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
      zIndex: number(placement.zIndex),
      quality: number(placement.quality),
      ...(opacity === undefined ? {} : { opacity }),
      keepRatio,
      crop: crop && { x: number(crop.x), y: number(crop.y), width: number(crop.width), height: number(crop.height) },
      ...(updatedAt === undefined ? {} : { updatedAt }),
    }
  })
  const memos = records(root.memos).map((memo) => {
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
      hidden,
      ...(fontSize === undefined ? {} : { fontSize }),
      side,
    }
  })
  unique(assets.map(({ id }) => id))
  unique(placements.map(({ id }) => id))
  unique(memos.map(({ id }) => id))
  unique(memos.map(({ placementId }) => placementId))
  return { format, version, title: string(root.title), assets, placements, memos }
}
