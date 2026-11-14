import { memoSides, resizeMemo, validateMemoUpdate, type Memo, type MemoUpdate, type Size } from "@/entities/project"

import type { createCommitEdit, WriteTransaction } from "./commit-edit"

const initialMemoHeight = 72
const minimumMemoWidth = 120

async function readProjectMemo(tx: WriteTransaction, projectId: string, memoId: string) {
  const memo = await tx.objectStore("memos").get(memoId)
  const placement = memo && await tx.objectStore("placements").get(memo.placementId)
  if (!memo || placement?.projectId !== projectId) throw new Error("Memo no longer exists")
  return memo
}

export function memoStorage(commitEdit: ReturnType<typeof createCommitEdit>) {
  return {
    async addMemo(projectId: string, placementId: string) {
      await commitEdit(projectId, async (tx) => {
        const placement = await tx.objectStore("placements").get(placementId)
        if (placement?.projectId !== projectId) throw new Error("Placement no longer exists")
        const memos = tx.objectStore("memos")
        if (await memos.index("placement").getKey(placementId) !== undefined) return false

        await memos.add({
          id: crypto.randomUUID(),
          placementId,
          side: "bottom",
          width: Math.max(minimumMemoWidth, placement.width),
          height: initialMemoHeight,
        })
        return true
      })
    },

    async updateMemoSide(projectId: string, memoId: string, side: Memo["side"]) {
      if (!memoSides.includes(side)) throw new Error("Invalid memo side")
      await commitEdit(projectId, async (tx) => {
        const memos = tx.objectStore("memos")
        const memo = await readProjectMemo(tx, projectId, memoId)
        if (memo.side === side) return false
        await memos.put({ ...memo, side })
        return true
      })
    },

    async updateMemoVisibility(projectId: string, memoId: string, hidden: boolean) {
      await commitEdit(projectId, async (tx) => {
        const memos = tx.objectStore("memos")
        const memo = await readProjectMemo(tx, projectId, memoId)
        if ((memo.hidden ?? false) === hidden) return false
        await memos.put({ ...memo, hidden })
        return true
      })
    },

    async updateMemoSize(projectId: string, memoId: string, size: Size) {
      await commitEdit(projectId, async (tx) => {
        const memos = tx.objectStore("memos")
        const memo = await readProjectMemo(tx, projectId, memoId)

        await memos.put(resizeMemo(memo, size))
        return true
      })
    },

    async saveMemoUpdate(projectId: string, update: MemoUpdate) {
      validateMemoUpdate(update)
      await commitEdit(projectId, async (tx) => {
        await readProjectMemo(tx, projectId, update.memoId)

        const updates = tx.objectStore("memoUpdates")
        if (await updates.getKey([update.memoId, update.updateId]) !== undefined) return false

        await updates.add(update)
        return true
      })
    },
  }
}
