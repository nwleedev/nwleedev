import { readMemoBodies, type Asset, type Memo, type Placement, type ProjectDocument } from "@/entities/project"

export const manifestName = "manifest.json"
export const format = "nwlee.canvas"
export const legacyVersion = 1
export const version = 2

export type Manifest = {
  format: typeof format
  version: typeof version
  title: string
  assets: readonly Omit<Asset, "projectId" | "original">[]
  placements: readonly Omit<Placement, "projectId">[]
  memos: readonly (Memo & { body: string })[]
}

export function originalEntry(index: number) {
  return `originals/${index}`
}

export function buildManifest(document: ProjectDocument): Manifest {
  const bodies = readMemoBodies(document.memoUpdates)

  return {
    format,
    version,
    title: document.project.title,
    assets: document.assets.map(({ id, mimeType, originalWidth, originalHeight, name, original }) => ({
      id, mimeType, originalWidth, originalHeight,
      name: name ?? (original instanceof File ? original.name || undefined : undefined),
    })),
    placements: document.placements.map(({ id, assetId, x, y, width, height, zIndex, quality, opacity, keepRatio, crop, updatedAt }) => ({
      id, assetId, x, y, width, height, zIndex, quality, keepRatio, crop,
      ...(opacity === undefined ? {} : { opacity }),
      ...(updatedAt === undefined ? {} : { updatedAt }),
    })),
    memos: document.memos.map((memo) => ({ ...memo, body: bodies.get(memo.id) ?? "" })),
  }
}
