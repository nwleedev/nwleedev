import { createMemoText, validateDocument, type ProjectDocument } from "@/entities/project"

import type { Manifest } from "./manifest"

type ReadOriginal = (index: number, asset: Manifest["assets"][number]) => Promise<Blob>

export async function restoreDocument(manifest: Manifest, readOriginal: ReadOriginal, signal?: AbortSignal) {
  const projectId = crypto.randomUUID()
  const assetIds = new Map(manifest.assets.map(({ id }) => [id, crypto.randomUUID()]))
  const placementIds = new Map(manifest.placements.map(({ id }) => [id, crypto.randomUUID()]))
  const assets: ProjectDocument["assets"][number][] = []
  for (const [index, asset] of manifest.assets.entries()) {
    signal?.throwIfAborted()
    const original = await readOriginal(index, asset)
    assets.push({ ...asset, id: mapped(assetIds, asset.id), projectId, original })
  }
  signal?.throwIfAborted()
  const placements = manifest.placements.map((placement) => ({
    ...placement, id: mapped(placementIds, placement.id), projectId,
    assetId: mapped(assetIds, placement.assetId),
  }))
  const memoUpdates: ProjectDocument["memoUpdates"][number][] = []
  const memos = manifest.memos.map(({ body, ...memo }) => {
    const id = crypto.randomUUID()
    const text = createMemoText()
    try {
      text.replace(0, 0, body)
      const payload = text.takeUpdate()
      if (payload) memoUpdates.push({ memoId: id, updateId: crypto.randomUUID(), payload })
    } finally {
      text.destroy()
    }
    return {
      ...memo,
      id,
      projectId,
      ...(memo.placementId ? { placementId: mapped(placementIds, memo.placementId) } : {}),
    }
  })
  const document = {
    project: { id: projectId, title: manifest.title, updatedAt: Date.now(), revision: 0 },
    assets, placements, memos, memoUpdates,
  }
  validateDocument(document)
  return document
}

function mapped(ids: ReadonlyMap<string, string>, id: string) {
  const value = ids.get(id)
  if (!value) throw new Error("Missing archive reference")
  return value
}
