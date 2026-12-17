import {
  attachedMemoRect,
  readMemoBodies,
  type Asset,
  type ImageGroup,
  type Memo,
  type MemoSide,
  type Placement,
  type ProjectDocument,
} from "@/entities/project"

export const manifestName = "manifest.json"
export const format = "nwlee.canvas"
export const legacyVersion = 1
export const legacyVersionV2 = 2
export const version = 3
export const supportedVersions = [legacyVersion, legacyVersionV2, version] as const

export type ArchiveVersion = (typeof supportedVersions)[number]
export type ManifestAsset = Omit<Asset, "projectId" | "original">
export type ManifestGroup = Omit<ImageGroup, "projectId">
export type ManifestPlacement = Omit<Placement, "projectId">

export type ManifestDetachedMemo = {
  id: string
  x: number
  y: number
  zIndex: number
  width: number
  height: number
  body: string
  fontSize?: number
  backgroundColor?: string
  placementId?: undefined
  side?: undefined
  hidden?: undefined
}

export type ManifestLegacyAttachedMemo = {
  id: string
  placementId: string
  side: MemoSide
  width: number
  height: number
  body: string
  fontSize?: number
  backgroundColor?: string
  hidden?: boolean
  x?: undefined
  y?: undefined
  zIndex?: undefined
}

export type ManifestMemo = ManifestDetachedMemo | ManifestLegacyAttachedMemo

export type Manifest = {
  format: typeof format
  version: typeof version
  sourceVersion?: ArchiveVersion
  title: string
  assets: readonly ManifestAsset[]
  placements: readonly ManifestPlacement[]
  groups: readonly ManifestGroup[]
  memos: readonly ManifestMemo[]
}

export function originalEntry(index: number) {
  return `originals/${index}`
}

function buildManifestMemo(
  memo: Memo,
  body: string,
  placementsById: ReadonlyMap<string, Placement>,
): ManifestDetachedMemo {
  if (memo.x !== undefined && memo.y !== undefined) {
    return {
      id: memo.id,
      x: memo.x,
      y: memo.y,
      zIndex: memo.zIndex ?? 0,
      width: memo.width,
      height: memo.height,
      body,
      ...(memo.fontSize === undefined ? {} : { fontSize: memo.fontSize }),
      ...(memo.backgroundColor === undefined ? {} : { backgroundColor: memo.backgroundColor }),
    }
  }
  const host = memo.placementId === undefined ? undefined : placementsById.get(memo.placementId)
  if (!host) throw new Error("Invalid memo position")
  const rect = attachedMemoRect(host, memo)
  return {
    id: memo.id,
    x: rect.x,
    y: rect.y,
    zIndex: memo.zIndex ?? host.zIndex + 1,
    width: rect.width,
    height: rect.height,
    body,
    ...(memo.fontSize === undefined ? {} : { fontSize: memo.fontSize }),
    ...(memo.backgroundColor === undefined ? {} : { backgroundColor: memo.backgroundColor }),
  }
}

export function buildManifest(document: ProjectDocument): Manifest {
  const bodies = readMemoBodies(document.memoUpdates)
  const placementsById = new Map(document.placements.map((placement) => [placement.id, placement]))

  return {
    format,
    version,
    title: document.project.title,
    assets: document.assets.map(({ id, mimeType, originalWidth, originalHeight, name, original }) => ({
      id,
      mimeType,
      originalWidth,
      originalHeight,
      name: name ?? (original instanceof File ? original.name || undefined : undefined),
    })),
    groups: (document.groups ?? []).map(({ id, order, zIndex, label, border }) => ({
      id,
      order,
      zIndex,
      ...(label === undefined ? {} : { label }),
      ...(border === undefined ? {} : { border: { ...border } }),
    })),
    placements: document.placements.map(({
      id, assetId, x, y, width, height, zIndex, quality, opacity,
      keepRatio, crop, updatedAt, registrationOrder, label, border, groupId,
    }) => ({
      id,
      assetId,
      x,
      y,
      width,
      height,
      zIndex,
      quality,
      ...(opacity === undefined ? {} : { opacity }),
      ...(keepRatio === undefined ? {} : { keepRatio }),
      ...(crop === undefined ? {} : { crop: { ...crop } }),
      ...(updatedAt === undefined ? {} : { updatedAt }),
      ...(registrationOrder === undefined ? {} : { registrationOrder }),
      ...(label === undefined ? {} : { label }),
      ...(border === undefined ? {} : { border: { ...border } }),
      ...(groupId === undefined ? {} : { groupId }),
    })),
    memos: document.memos.map((memo) => buildManifestMemo(memo, bodies.get(memo.id) ?? "", placementsById)),
  }
}
