import {
  attachedMemoRect,
  createMemoText,
  defaultBorderStyle,
  nextSceneZIndex,
  validateDocument,
  type ImageGroup,
  type Memo,
  type MemoUpdate,
  type Placement,
  type ProjectDocument,
} from "@/entities/project"

import type { Manifest } from "./manifest"

type ReadOriginal = (index: number, asset: Manifest["assets"][number]) => Promise<Blob>

function writeMemoUpdate(memoId: string, body: string, memoUpdates: MemoUpdate[]) {
  if (body.length === 0) return
  const text = createMemoText()
  try {
    text.replace(0, 0, body)
    const payload = text.takeUpdate()
    if (payload) memoUpdates.push({ memoId, updateId: crypto.randomUUID(), payload })
  } finally {
    text.destroy()
  }
}

export async function restoreDocument(manifest: Manifest, readOriginal: ReadOriginal, signal?: AbortSignal) {
  const projectId = crypto.randomUUID()
  const assetIds = new Map(manifest.assets.map(({ id }) => [id, crypto.randomUUID()]))
  const placementIds = new Map(manifest.placements.map(({ id }) => [id, crypto.randomUUID()]))
  const groupIds = new Map(manifest.groups.map(({ id }) => [id, crypto.randomUUID()]))

  const assets: ProjectDocument["assets"][number][] = []
  for (const [index, asset] of manifest.assets.entries()) {
    signal?.throwIfAborted()
    const original = await readOriginal(index, asset)
    assets.push({ ...asset, id: mapped(assetIds, asset.id), projectId, original })
  }
  signal?.throwIfAborted()

  const groups: ImageGroup[] = manifest.groups.map((group) => ({
    ...group,
    id: mapped(groupIds, group.id),
    projectId,
    border: group.border ? { ...group.border } : { ...defaultBorderStyle },
  }))

  const placementByOldId = new Map<string, Placement>()
  const placements: Placement[] = manifest.placements.map((placement) => {
    const restored: Placement = {
      ...placement,
      id: mapped(placementIds, placement.id),
      projectId,
      assetId: mapped(assetIds, placement.assetId),
      border: placement.border ? { ...placement.border } : { ...defaultBorderStyle },
      ...(placement.crop === undefined ? {} : { crop: { ...placement.crop } }),
      ...(placement.groupId === undefined ? {} : { groupId: mapped(groupIds, placement.groupId) }),
    }
    placementByOldId.set(placement.id, restored)
    return restored
  })

  const memoUpdates: MemoUpdate[] = []
  const memos: Memo[] = []
  let nextZ = nextSceneZIndex(placements, groups, memos)

  for (const memo of manifest.memos) {
    if (memo.placementId !== undefined && memo.x === undefined) {
      const host = placementByOldId.get(memo.placementId)
      if (!host) throw new Error("Missing archive reference")
      if (memo.hidden === true && memo.body.trim() === "") continue

      const id = crypto.randomUUID()
      const rect = attachedMemoRect(host, { width: memo.width, height: memo.height, side: memo.side })
      memos.push({
        id,
        projectId,
        x: rect.x,
        y: rect.y,
        zIndex: nextZ,
        width: rect.width,
        height: rect.height,
        ...(memo.fontSize === undefined ? {} : { fontSize: memo.fontSize }),
        ...(memo.backgroundColor === undefined ? {} : { backgroundColor: memo.backgroundColor }),
      })
      nextZ += 1
      writeMemoUpdate(id, memo.body, memoUpdates)
      continue
    }

    if (memo.x !== undefined && memo.y !== undefined) {
      const id = crypto.randomUUID()
      memos.push({
        id,
        projectId,
        x: memo.x,
        y: memo.y,
        zIndex: memo.zIndex,
        width: memo.width,
        height: memo.height,
        ...(memo.fontSize === undefined ? {} : { fontSize: memo.fontSize }),
        ...(memo.backgroundColor === undefined ? {} : { backgroundColor: memo.backgroundColor }),
      })
      if (memo.zIndex >= nextZ) nextZ = memo.zIndex + 1
      writeMemoUpdate(id, memo.body, memoUpdates)
      continue
    }

    throw new Error("Invalid archive memo")
  }

  const document: ProjectDocument = {
    project: { id: projectId, title: manifest.title, updatedAt: Date.now(), revision: 0 },
    assets,
    placements,
    groups,
    memos,
    memoUpdates,
  }
  validateDocument(document)
  return document
}

function mapped(ids: ReadonlyMap<string, string>, id: string) {
  const value = ids.get(id)
  if (!value) throw new Error("Missing archive reference")
  return value
}
