import {
  createDetachedMemo,
  defaultMemoBackgroundColor,
  moveMemo as applyMoveMemo,
  nextSceneZIndex,
  resizeMemo,
  validateMemoBackgroundColor,
  validateMemoFontSize,
  validateMemoUpdate,
  type ChangedSize,
  type Memo,
  type MemoUpdate,
} from "@/entities/project"

import type { createCommitEdit, WriteTransaction } from "./commit-edit"
import { keyPrefix } from "./placement-records"

async function readProjectMemo(tx: WriteTransaction, projectId: string, memoId: string) {
  const memo = await tx.objectStore("memos").get(memoId)
  if (!memo || memo.projectId !== projectId) throw new Error("Memo no longer exists")
  return memo
}

function sameMemoFrame(left: Memo, right: Memo) {
  if (left.x !== right.x || left.y !== right.y) return false
  return left.width === right.width && left.height === right.height
}

export function memoStorage(commitEdit: ReturnType<typeof createCommitEdit>) {
  async function removeMemos(projectId: string, memoIds: readonly string[]): Promise<boolean> {
    const targetIds = [...new Set(memoIds)]
    if (targetIds.length === 0) return false
    const revision = await commitEdit(projectId, async (tx) => {
      const memosStore = tx.objectStore("memos")
      const updatesStore = tx.objectStore("memoUpdates")
      let deleted = false
      for (const memoId of targetIds) {
        const memo = await memosStore.get(memoId)
        if (memo?.projectId !== projectId) continue
        await updatesStore.delete(keyPrefix(memoId))
        await memosStore.delete(memoId)
        deleted = true
      }
      return deleted
    }, "skip")
    return revision !== undefined
  }

  return {
    async createMemo(
      projectId: string,
      position: { x: number; y: number },
      presetId?: string,
    ): Promise<string> {
      if ((!Number.isFinite(position.x)) || (!Number.isFinite(position.y))) {
        throw new Error("Invalid memo position")
      }
      if ((presetId !== undefined) && (presetId.length === 0)) {
        throw new Error("Invalid memo id")
      }
      const id = presetId ?? crypto.randomUUID()
      await commitEdit(projectId, async (tx) => {
        const range = keyPrefix(projectId)
        const [placements, groups, memos] = await Promise.all([
          tx.objectStore("placements").index("projectOrder").getAll(range),
          tx.objectStore("groups").index("projectOrder").getAll(range),
          tx.objectStore("memos").index("projectOrder").getAll(range),
        ])
        const zIndex = nextSceneZIndex(placements, groups, memos)
        await tx.objectStore("memos").add(createDetachedMemo(id, projectId, position, zIndex))
        return true
      })
      return id
    },

    async moveMemo(projectId: string, memoId: string, x: number, y: number): Promise<number | undefined> {
      return commitEdit(projectId, async (tx) => {
        const memo = await readProjectMemo(tx, projectId, memoId)
        const moved = applyMoveMemo(memo, x, y)
        if (moved.x === memo.x && moved.y === memo.y) return false
        await tx.objectStore("memos").put(moved)
        return true
      })
    },

    async deleteMemo(projectId: string, memoId: string): Promise<boolean> {
      return removeMemos(projectId, [memoId])
    },

    async deleteMemos(projectId: string, memoIds: readonly string[]): Promise<boolean> {
      return removeMemos(projectId, memoIds)
    },

    async updateMemoFontSize(projectId: string, memoId: string, fontSize: number): Promise<number | undefined> {
      validateMemoFontSize(fontSize)
      return commitEdit(projectId, async (tx) => {
        const memo = await readProjectMemo(tx, projectId, memoId)
        if (memo.fontSize === fontSize) return false
        await tx.objectStore("memos").put({ ...memo, fontSize })
        return true
      })
    },

    async updateMemoBackgroundColor(projectId: string, memoId: string, backgroundColor: string): Promise<number | undefined> {
      validateMemoBackgroundColor(backgroundColor)
      return commitEdit(projectId, async (tx) => {
        const memo = await readProjectMemo(tx, projectId, memoId)
        if ((memo.backgroundColor ?? defaultMemoBackgroundColor).toUpperCase() === backgroundColor.toUpperCase()) return false
        await tx.objectStore("memos").put({ ...memo, backgroundColor })
        return true
      })
    },

    async updateMemoSide(projectId: string, memoId: string, side: Memo["side"]): Promise<number | undefined> {
      void projectId
      void memoId
      void side
      return undefined
    },

    async setMemoVisibility(projectId: string, placementId: string, visible: boolean): Promise<number | undefined> {
      void projectId
      void placementId
      void visible
      return undefined
    },

    async updateMemoSize(
      projectId: string,
      memoId: string,
      size: ChangedSize & { dx?: number; dy?: number },
    ) {
      return commitEdit(projectId, async (tx) => {
        const memos = tx.objectStore("memos")
        const memo = await readProjectMemo(tx, projectId, memoId)

        const resized = resizeMemo(memo, size)
        if (sameMemoFrame(memo, resized)) return false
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
