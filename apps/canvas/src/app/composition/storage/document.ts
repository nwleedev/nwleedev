import type { IDBPDatabase } from "idb"

import {
  applyPlacementDimension,
  applyPlacementGeometry,
  moveMemo as applyMoveMemo,
  samePlacementGeometry,
  validateDocument,
  validatePlacementGeometry,
  validateProject,
  validateSize,
  type Asset,
  type DeleteObjectsInput,
  type Memo,
  type MemoUpdate,
  type Placement,
  type ProjectChange,
  type ProjectDocument,
  type SceneCommitInput,
} from "@/entities/project"

import { commitWrite, createCommitEdit, stores } from "./commit-edit"
import { groupStorage } from "./group-storage"
import { memoStorage } from "./memo-storage"
import {
  cleanupProjectAfterPlacementRemoval,
  deletePlacementRecords,
  keyPrefix,
  readProjectGroup,
  readProjectPlacement,
} from "./placement-records"
import { placementStorage } from "./placement-storage"
import type { Schema } from "./schema"

function sameMemoFrame(left: Memo, right: Memo): boolean {
  const samePosition = (left.x === right.x) && (left.y === right.y)
  const sameSize = (left.width === right.width) && (left.height === right.height)
  return samePosition && sameSize
}

function hasSceneChanges(changes: SceneCommitInput): boolean {
  const hasPlacementOrGroup =
    ((changes.placements?.length ?? 0) > 0) || ((changes.groupResizes?.length ?? 0) > 0)
  const hasMemoChange =
    ((changes.memoMoves?.length ?? 0) > 0) || ((changes.memoSizes?.length ?? 0) > 0)
  return hasPlacementOrGroup || hasMemoChange
}

function hasDeleteTargets(targets: DeleteObjectsInput): boolean {
  const hasGroupOrPlacement =
    ((targets.groupIds?.length ?? 0) > 0) || ((targets.placementIds?.length ?? 0) > 0)
  const hasMemos = (targets.memoIds?.length ?? 0) > 0
  return hasGroupOrPlacement || hasMemos
}

export function documentStorage(
  database: () => Promise<IDBPDatabase<Schema>>,
  publish: (change: ProjectChange) => void,
) {
  const commitEdit = createCommitEdit(database, publish)
  return {
    ...placementStorage(commitEdit),
    ...groupStorage(commitEdit),
    ...memoStorage(commitEdit),

    async commitScene(projectId: string, changes: SceneCommitInput): Promise<number | undefined> {
      if (!hasSceneChanges(changes)) return undefined
      return commitEdit(projectId, async (tx, updatedAt) => {
        const placementsStore = tx.objectStore("placements")
        const assetsStore = tx.objectStore("assets")
        const memosStore = tx.objectStore("memos")
        const placementById = new Map<string, Placement>()
        const dirtyPlacementIds = new Set<string>()
        const assetsById = new Map<string, Asset>()
        const memoById = new Map<string, Memo>()
        const dirtyMemoIds = new Set<string>()

        async function loadPlacement(id: string): Promise<Placement> {
          const cached = placementById.get(id)
          if (cached !== undefined) return cached
          const placement = await readProjectPlacement(tx, projectId, id)
          placementById.set(id, placement)
          return placement
        }

        async function loadAsset(assetId: string): Promise<Asset> {
          const cached = assetsById.get(assetId)
          if (cached !== undefined) return cached
          const asset = await assetsStore.get([projectId, assetId])
          if (!asset) throw new Error("Invalid placement reference")
          assetsById.set(assetId, asset)
          return asset
        }

        async function loadMemo(id: string): Promise<Memo> {
          const cached = memoById.get(id)
          if (cached !== undefined) return cached
          const memo = await memosStore.get(id)
          if ((!memo) || (memo.projectId !== projectId)) throw new Error("Memo no longer exists")
          memoById.set(id, memo)
          return memo
        }

        for (const { id, change } of changes.placements ?? []) {
          const placement = await loadPlacement(id)
          const asset = await loadAsset(placement.assetId)
          const next = change.kind === "dimension"
            ? applyPlacementDimension(placement, asset, change)
            : applyPlacementGeometry(placement, change)
          validatePlacementGeometry(next, asset)
          if (!samePlacementGeometry(placement, next)) {
            placementById.set(id, { ...next, updatedAt })
            dirtyPlacementIds.add(id)
          }
        }

        for (const resize of changes.groupResizes ?? []) {
          await readProjectGroup(tx, projectId, resize.groupId)
          for (const entry of resize.members) {
            const placement = await loadPlacement(entry.id)
            if (placement.groupId !== resize.groupId) throw new Error("Placement does not belong to group")
            const asset = await loadAsset(placement.assetId)
            const next: Placement = {
              ...placement,
              x: entry.x,
              y: entry.y,
              width: entry.width,
              height: entry.height,
            }
            validatePlacementGeometry(next, asset)
            if (!samePlacementGeometry(placement, next)) {
              placementById.set(entry.id, { ...next, updatedAt })
              dirtyPlacementIds.add(entry.id)
            }
          }
        }

        for (const move of changes.memoMoves ?? []) {
          const memo = await loadMemo(move.id)
          const moved = applyMoveMemo(memo, move.x, move.y)
          if ((moved.x !== memo.x) || (moved.y !== memo.y)) {
            memoById.set(move.id, moved)
            dirtyMemoIds.add(move.id)
          }
        }

        for (const size of changes.memoSizes ?? []) {
          if ((size.x !== undefined) && (!Number.isFinite(size.x))) throw new Error("Invalid memo position")
          if ((size.y !== undefined) && (!Number.isFinite(size.y))) throw new Error("Invalid memo position")
          const memo = await loadMemo(size.id)
          const next: Memo = {
            ...memo,
            width: size.width,
            height: size.height,
            ...(size.x !== undefined ? { x: size.x } : {}),
            ...(size.y !== undefined ? { y: size.y } : {}),
          }
          validateSize(next)
          if (!sameMemoFrame(memo, next)) {
            memoById.set(size.id, next)
            dirtyMemoIds.add(size.id)
          }
        }

        if ((dirtyPlacementIds.size === 0) && (dirtyMemoIds.size === 0)) return false
        for (const id of dirtyPlacementIds) {
          const updated = placementById.get(id)
          if (updated !== undefined) await placementsStore.put(updated)
        }
        for (const id of dirtyMemoIds) {
          const updated = memoById.get(id)
          if (updated !== undefined) await memosStore.put(updated)
        }
        return true
      })
    },

    async deleteObjects(projectId: string, targets: DeleteObjectsInput): Promise<number | undefined> {
      if (!hasDeleteTargets(targets)) return undefined
      const groupIds = [...new Set(targets.groupIds ?? [])]
      const explicitPlacementIds = [...new Set(targets.placementIds ?? [])]
      const memoIds = [...new Set(targets.memoIds ?? [])]

      return commitEdit(projectId, async (tx, updatedAt) => {
        const groupsStore = tx.objectStore("groups")
        const placementsStore = tx.objectStore("placements")
        const assetsStore = tx.objectStore("assets")
        const memosStore = tx.objectStore("memos")
        const memoUpdatesStore = tx.objectStore("memoUpdates")

        const validGroupIds = new Set<string>()
        for (const groupId of groupIds) {
          const group = await groupsStore.get(groupId)
          if (group?.projectId === projectId) validGroupIds.add(groupId)
        }

        const placementIdsToDelete = new Set<string>(explicitPlacementIds)
        if (validGroupIds.size > 0) {
          const allPlacements = await placementsStore.index("projectOrder").getAll(keyPrefix(projectId))
          for (const placement of allPlacements) {
            if ((placement.groupId !== undefined) && validGroupIds.has(placement.groupId)) {
              placementIdsToDelete.add(placement.id)
            }
          }
        }

        const assetIds = new Set<string>()
        let removedPlacement = false
        for (const placementId of placementIdsToDelete) {
          const placement = await placementsStore.get(placementId)
          if (placement?.projectId !== projectId) continue
          assetIds.add(placement.assetId)
          await deletePlacementRecords(tx, placementId)
          removedPlacement = true
        }

        for (const assetId of assetIds) {
          const assetKey: [string, string] = [projectId, assetId]
          if (await placementsStore.index("asset").count(assetKey) === 0) {
            await assetsStore.delete(assetKey)
          }
        }

        let removedGroup = false
        for (const groupId of validGroupIds) {
          await groupsStore.delete(groupId)
          removedGroup = true
        }

        let removedMemo = false
        for (const memoId of memoIds) {
          const memo = await memosStore.get(memoId)
          if (memo?.projectId !== projectId) continue
          await memoUpdatesStore.delete(keyPrefix(memoId))
          await memosStore.delete(memoId)
          removedMemo = true
        }

        const removedPlacementOrGroup = removedPlacement || removedGroup
        if (removedPlacementOrGroup) {
          await cleanupProjectAfterPlacementRemoval(tx, projectId, updatedAt)
        }

        return removedPlacementOrGroup || removedMemo
      }, "skip")
    },

    async deleteDocument(id: string) {
      const db = await database()
      const tx = db.transaction(stores, "readwrite")
      return commitWrite(tx, async () => {
        const projects = tx.objectStore("projects")
        if (await projects.getKey(id) === undefined) return false

        const range = keyPrefix(id)
        const groupsStore = tx.objectStore("groups")
        const memosStore = tx.objectStore("memos")
        const memoUpdatesStore = tx.objectStore("memoUpdates")
        const placementsStore = tx.objectStore("placements")

        const [groupIds, memoIds, placementIds] = await Promise.all([
          groupsStore.index("projectOrder").getAllKeys(range),
          memosStore.index("projectOrder").getAllKeys(range),
          placementsStore.index("projectOrder").getAllKeys(range),
        ])
        for (const groupId of groupIds) await groupsStore.delete(groupId)
        for (const memoId of memoIds) {
          await memoUpdatesStore.delete(keyPrefix(memoId))
          await memosStore.delete(memoId)
        }
        for (const placementId of placementIds) await deletePlacementRecords(tx, placementId)
        await tx.objectStore("assets").delete(range)
        await projects.delete(id)
        return true
      })
    },

    async addDocument(document: Omit<ProjectDocument, "memoUpdates"> & { memoUpdates?: readonly MemoUpdate[] }) {
      const { assets, placements, memos } = document
      const groups = document.groups ?? []
      const memoUpdates = document.memoUpdates ?? []
      const db = await database()
      const savedAt = Date.now()
      const project = validateProject({ ...document.project, createdAt: savedAt, updatedAt: savedAt })
      validateDocument({ ...document, project, groups, memoUpdates })
      const tx = db.transaction(stores, "readwrite")

      await commitWrite(tx, async () => {
        await tx.objectStore("projects").add(project)
        for (const asset of assets) await tx.objectStore("assets").add(asset)
        for (const group of groups) await tx.objectStore("groups").add(group)
        for (const placement of placements) await tx.objectStore("placements").add(placement)
        for (const memo of memos) await tx.objectStore("memos").add(memo)
        for (const update of memoUpdates) await tx.objectStore("memoUpdates").add(update)
      })
      publish({ projectId: project.id, revision: project.revision })
    },

    async readDocument(id: string): Promise<ProjectDocument | undefined> {
      const db = await database()
      const tx = db.transaction(stores)
      const completion = tx.done
      void completion.catch(() => undefined)
      const range = keyPrefix(id)
      const project = await tx.objectStore("projects").get(id)

      if (!project) {
        await completion
        return undefined
      }

      const [assets, placements, groups, memos] = await Promise.all([
        tx.objectStore("assets").getAll(range),
        tx.objectStore("placements").index("projectOrder").getAll(range),
        tx.objectStore("groups").index("projectOrder").getAll(range),
        tx.objectStore("memos").index("projectOrder").getAll(range),
      ])
      const updates = tx.objectStore("memoUpdates")
      const changes = await Promise.all(memos.map(({ id: memoId }) => updates.getAll(keyPrefix(memoId))))
      const memoUpdates = changes.flat()
      await completion
      const document = { project: validateProject(project), assets, placements, groups, memos, memoUpdates }
      validateDocument(document)
      return document
    },
  }
}
