import { attachMemo, defaultMemoBackgroundColor, memoSides, resizeMemo, validateMemoBackgroundColor, validateMemoFontSize, validateMemoUpdate, type ChangedSize, type Memo, type MemoUpdate } from "@/entities/project"

import type { createCommitEdit, WriteTransaction } from "./commit-edit"

async function readProjectMemo(tx: WriteTransaction, projectId: string, memoId: string) {
  const memo = await tx.objectStore("memos").get(memoId)
  const placement = memo && await tx.objectStore("placements").get(memo.placementId)
  if (!memo || placement?.projectId !== projectId) throw new Error("Memo no longer exists")
  return memo
}

export function memoStorage(commitEdit: ReturnType<typeof createCommitEdit>) {
  return {
    async updateMemoFontSize(projectId: string, memoId: string, fontSize: number) {
      validateMemoFontSize(fontSize)
      await commitEdit(projectId, async (tx) => {
        const memo = await readProjectMemo(tx, projectId, memoId)
        if (memo.fontSize === fontSize) return false
        await tx.objectStore("memos").put({ ...memo, fontSize })
        return true
      })
    },

    async updateMemoBackgroundColor(projectId: string, memoId: string, backgroundColor: string) {
      validateMemoBackgroundColor(backgroundColor)
      await commitEdit(projectId, async (tx) => {
        const memo = await readProjectMemo(tx, projectId, memoId)
        if ((memo.backgroundColor ?? defaultMemoBackgroundColor).toUpperCase() === backgroundColor.toUpperCase()) return false
        await tx.objectStore("memos").put({ ...memo, backgroundColor })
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

    async setMemoVisibility(projectId: string, placementId: string, visible: boolean) {
      await commitEdit(projectId, async (tx) => {
        const placement = await tx.objectStore("placements").get(placementId)
        if (placement?.projectId !== projectId) throw new Error("Placement no longer exists")
        const memos = tx.objectStore("memos")
        const memo = await memos.index("placement").get(placementId)
        if (!memo) {
          if (!visible) return false
          await memos.add(attachMemo(crypto.randomUUID(), placement))
          return true
        }

        const hidden = !visible
        if ((memo.hidden ?? false) === hidden) return false
        await memos.put({ ...memo, hidden })
        return true
      })
    },

    async updateMemoSize(projectId: string, memoId: string, size: ChangedSize) {
      return commitEdit(projectId, async (tx) => {
        const memos = tx.objectStore("memos")
        const memo = await readProjectMemo(tx, projectId, memoId)

        const resized = resizeMemo(memo, size)
        if (resized.width === memo.width && resized.height === memo.height) return false
        await memos.put(resized)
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
