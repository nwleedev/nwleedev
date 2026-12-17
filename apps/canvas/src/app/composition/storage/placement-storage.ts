import {
  applyPlacementDimension,
  applyPlacementGeometry,
  defaultBorderStyle,
  defaultOpacity,
  maximumQuality,
  nextRegistrationOrder,
  nextSceneZIndex,
  normalizeLabel,
  placeOriginal,
  samePlacementGeometry,
  validateAsset,
  validateBorderStyle,
  validateDocument,
  validateOpacity,
  validatePlacementGeometry,
  validateQuality,
  type Asset,
  type BorderStyle,
  type ImageGroup,
  type Memo,
  type MemoUpdate,
  type Placement,
  type PlacementGeometry,
} from "@/entities/project"

import type { createCommitEdit } from "./commit-edit"
import {
  cleanupProjectAfterPlacementRemoval,
  deletePlacementRecords,
  keyPrefix,
  readProjectPlacement,
  sameBorderStyle,
} from "./placement-records"

function hasPastedEntries(
  placements: readonly Placement[],
  groups: readonly ImageGroup[],
  memos: readonly Memo[],
  memoUpdates: readonly MemoUpdate[],
) {
  if (placements.length > 0 || groups.length > 0) return true
  return memos.length > 0 || memoUpdates.length > 0
}

export function placementStorage(commitEdit: ReturnType<typeof createCommitEdit>) {
  async function removePlacements(projectId: string, placementIds: readonly string[]) {
    const targetIds = [...new Set(placementIds)]
    if (targetIds.length === 0) return false
    const revision = await commitEdit(projectId, async (tx, updatedAt) => {
      const placementsStore = tx.objectStore("placements")
      const assetIds = new Set<string>()
      let removed = false

      for (const placementId of targetIds) {
        const placement = await placementsStore.get(placementId)
        if (placement?.projectId !== projectId) continue
        assetIds.add(placement.assetId)
        await deletePlacementRecords(tx, placementId)
        removed = true
      }

      if (!removed) return false

      for (const assetId of assetIds) {
        const assetKey: [string, string] = [projectId, assetId]
        if (await placementsStore.index("asset").count(assetKey) === 0) {
          await tx.objectStore("assets").delete(assetKey)
        }
      }

      await cleanupProjectAfterPlacementRemoval(tx, projectId, updatedAt)
      return true
    }, "skip")
    return revision !== undefined
  }

  return {
    async addImage(projectId: string, asset: Asset, memoVisible?: boolean) {
      void memoVisible
      validateAsset(asset, projectId)
      await commitEdit(projectId, async (tx, updatedAt) => {
        const range = keyPrefix(projectId)
        const placementsStore = tx.objectStore("placements")
        const [placements, groups, memos] = await Promise.all([
          placementsStore.index("projectOrder").getAll(range),
          tx.objectStore("groups").index("projectOrder").getAll(range),
          tx.objectStore("memos").index("projectOrder").getAll(range),
        ])
        const nextZ = nextSceneZIndex(placements, groups, memos)
        const registrationOrder = nextRegistrationOrder(placements)
        await tx.objectStore("assets").add(asset)
        const placement = {
          ...placeOriginal(asset, nextZ - 1, maximumQuality, registrationOrder),
          zIndex: nextZ,
          updatedAt,
        }
        await placementsStore.add(placement)
        return true
      })
    },

    async updateQuality(projectId: string, placementId: string, quality: number): Promise<number | undefined> {
      validateQuality(quality)
      return commitEdit(projectId, async (tx, updatedAt) => {
        const placement = await readProjectPlacement(tx, projectId, placementId)
        if (placement.quality === quality) return false
        await tx.objectStore("placements").put({ ...placement, quality, updatedAt })
        return true
      })
    },

    async updateOpacity(projectId: string, placementId: string, opacity: number): Promise<number | undefined> {
      validateOpacity(opacity)
      return commitEdit(projectId, async (tx, updatedAt) => {
        const placement = await readProjectPlacement(tx, projectId, placementId)
        if ((placement.opacity ?? defaultOpacity) === opacity) return false
        await tx.objectStore("placements").put({ ...placement, opacity, updatedAt })
        return true
      })
    },

    async updateLabel(projectId: string, placementId: string, label: string): Promise<number | undefined> {
      const normalized = normalizeLabel(label)
      return commitEdit(projectId, async (tx, updatedAt) => {
        const placement = await readProjectPlacement(tx, projectId, placementId)
        if (placement.label === normalized) return false
        await tx.objectStore("placements").put({ ...placement, label: normalized, updatedAt })
        return true
      })
    },

    async updateBorder(projectId: string, placementId: string, border: BorderStyle): Promise<number | undefined> {
      validateBorderStyle(border)
      return commitEdit(projectId, async (tx, updatedAt) => {
        const placement = await readProjectPlacement(tx, projectId, placementId)
        const current = placement.border ?? defaultBorderStyle
        if (sameBorderStyle(current, border)) return false
        await tx.objectStore("placements").put({ ...placement, border: { ...border }, updatedAt })
        return true
      })
    },

    async updatePlacement(projectId: string, placementId: string, change: PlacementGeometry) {
      return commitEdit(projectId, async (tx, updatedAt) => {
        const placement = await readProjectPlacement(tx, projectId, placementId)
        const asset = await tx.objectStore("assets").get([projectId, placement.assetId])
        if (!asset) throw new Error("Invalid placement reference")

        const next = change.kind === "dimension"
          ? applyPlacementDimension(placement, asset, change)
          : applyPlacementGeometry(placement, change)
        validatePlacementGeometry(next, asset)
        if (samePlacementGeometry(placement, next)) return false
        await tx.objectStore("placements").put({ ...next, updatedAt })
        return true
      })
    },

    async updatePlacementsBatch(
      projectId: string,
      updates: readonly { id: string; change: PlacementGeometry }[],
    ) {
      if (updates.length === 0) return undefined
      return commitEdit(projectId, async (tx, updatedAt) => {
        const placementsStore = tx.objectStore("placements")
        const assetsStore = tx.objectStore("assets")
        const currentById = new Map<string, Placement>()
        const assetsById = new Map<string, Asset>()
        let changed = false

        for (const { id, change } of updates) {
          const placement = currentById.get(id) ?? await readProjectPlacement(tx, projectId, id)
          let asset = assetsById.get(placement.assetId)
          if (!asset) {
            asset = await assetsStore.get([projectId, placement.assetId])
            if (!asset) throw new Error("Invalid placement reference")
            assetsById.set(placement.assetId, asset)
          }

          const next = change.kind === "dimension"
            ? applyPlacementDimension(placement, asset, change)
            : applyPlacementGeometry(placement, change)
          validatePlacementGeometry(next, asset)
          if (!samePlacementGeometry(placement, next)) {
            currentById.set(id, { ...next, updatedAt })
            changed = true
          }
        }

        if (!changed) return false
        for (const updated of currentById.values()) {
          await placementsStore.put(updated)
        }
        return true
      })
    },

    async deletePlacement(projectId: string, placementId: string) {
      return removePlacements(projectId, [placementId])
    },

    async deletePlacements(projectId: string, placementIds: readonly string[]) {
      return removePlacements(projectId, placementIds)
    },

    async pasteEntries(
      projectId: string,
      entries: {
        placements: readonly Placement[]
        groups: readonly ImageGroup[]
        memos: readonly Memo[]
        memoUpdates?: readonly MemoUpdate[]
      },
    ): Promise<{ placementIds: string[]; groupIds: string[]; memoIds: string[]; revision?: number }> {
      const memoUpdates = entries.memoUpdates ?? []
      if (!hasPastedEntries(entries.placements, entries.groups, entries.memos, memoUpdates)) {
        return { placementIds: [], groupIds: [], memoIds: [] }
      }

      let inserted = {
        placementIds: [] as string[],
        groupIds: [] as string[],
        memoIds: [] as string[],
      }

      const revision = await commitEdit(projectId, async (tx, updatedAt) => {
        const project = await tx.objectStore("projects").get(projectId)
        if (!project) throw new Error("Project no longer exists")

        const assetsStore = tx.objectStore("assets")
        const groupsStore = tx.objectStore("groups")
        const placementsStore = tx.objectStore("placements")
        const memosStore = tx.objectStore("memos")
        const memoUpdatesStore = tx.objectStore("memoUpdates")

        const assetIds = [...new Set(entries.placements.map((placement) => placement.assetId))]
        const assets: Asset[] = []
        for (const assetId of assetIds) {
          const asset = await assetsStore.get([projectId, assetId])
          if (!asset) throw new Error("Invalid placement reference")
          assets.push(asset)
        }

        const entryGroupIds = new Set(entries.groups.map((group) => group.id))
        const existingGroupIds = new Set<string>()
        for (const placement of entries.placements) {
          if (placement.groupId !== undefined && !entryGroupIds.has(placement.groupId)) {
            existingGroupIds.add(placement.groupId)
          }
        }
        const existingGroups: ImageGroup[] = []
        for (const groupId of existingGroupIds) {
          const group = await groupsStore.get(groupId)
          if (group?.projectId !== projectId) throw new Error("Invalid placement group reference")
          existingGroups.push(group)
        }

        const normalizedMemos = entries.memos.map((memo) => ({
          ...memo,
          projectId: memo.projectId ?? projectId,
          zIndex: memo.zIndex ?? 0,
        }))

        for (const memo of normalizedMemos) {
          if (typeof memo.x !== "number" || typeof memo.y !== "number") {
            throw new Error("Invalid memo")
          }
        }

        validateDocument({
          project,
          assets,
          placements: entries.placements,
          groups: [...entries.groups, ...existingGroups],
          memos: normalizedMemos,
          memoUpdates,
        })

        for (const group of entries.groups) {
          await groupsStore.add(group)
        }
        for (const placement of entries.placements) {
          await placementsStore.add({ ...placement, updatedAt })
        }
        for (const memo of normalizedMemos) {
          await memosStore.add(memo)
        }
        for (const update of memoUpdates) {
          await memoUpdatesStore.add(update)
        }

        inserted = {
          placementIds: entries.placements.map((placement) => placement.id),
          groupIds: entries.groups.map((group) => group.id),
          memoIds: normalizedMemos.map((memo) => memo.id),
        }
        return true
      })

      return revision !== undefined ? { ...inserted, revision } : inserted
    },
  }
}
