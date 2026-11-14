import type { WriteTransaction } from "./commit-edit"

export function keyPrefix(id: string) {
  return IDBKeyRange.bound([id], [id, []], false, true)
}

export async function deletePlacementRecords(tx: WriteTransaction, placementId: string) {
  const memos = tx.objectStore("memos")
  const memoId = await memos.index("placement").getKey(placementId)
  if (memoId !== undefined) {
    await tx.objectStore("memoUpdates").delete(keyPrefix(memoId))
    await memos.delete(memoId)
  }
  await tx.objectStore("placements").delete(placementId)
}
