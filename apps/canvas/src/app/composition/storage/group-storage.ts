import {
  arrangeGroup as layoutGroup,
  defaultBorderStyle,
  nextGroupOrder,
  nextSceneZIndex,
  normalizeLabel,
  samePlacementGeometry,
  validateBorderStyle,
  validatePlacementGeometry,
  type BorderStyle,
  type GroupLayoutDirection,
  type ImageGroup,
  type Placement,
} from "@/entities/project"

import type { createCommitEdit } from "./commit-edit"
import {
  cleanupProjectAfterPlacementRemoval,
  deletePlacementRecords,
  keyPrefix,
  readProjectGroup,
  readProjectPlacement,
  sameBorderStyle,
} from "./placement-records"

export function groupStorage(commitEdit: ReturnType<typeof createCommitEdit>) {
  return {
    async createGroup(
      projectId: string,
      placementIds: readonly string[],
      presetId?: string,
    ): Promise<string | undefined> {
      const targetIds = new Set(placementIds)
      if (targetIds.size < 2) return undefined
      if ((presetId !== undefined) && (presetId.length === 0)) {
        throw new Error("Invalid group id")
      }

      let createdId: string | undefined
      const revision = await commitEdit(projectId, async (tx, updatedAt) => {
        const range = keyPrefix(projectId)
        const placementsStore = tx.objectStore("placements")
        const groupsStore = tx.objectStore("groups")
        const [placements, groups, memos] = await Promise.all([
          placementsStore.index("projectOrder").getAll(range),
          groupsStore.index("projectOrder").getAll(range),
          tx.objectStore("memos").index("projectOrder").getAll(range),
        ])

        const members = placements.filter((placement) => targetIds.has(placement.id))
        if (members.length < 2) return false

        const id = presetId ?? crypto.randomUUID()
        const order = nextGroupOrder(groups)
        const zIndex = nextSceneZIndex(placements, groups, memos)
        const group: ImageGroup = {
          id,
          projectId,
          order,
          border: { ...defaultBorderStyle },
          zIndex,
        }
        await groupsStore.add(group)

        const memberIdSet = new Set<string>()
        for (const member of members) {
          memberIdSet.add(member.id)
          await placementsStore.put({ ...member, groupId: id, zIndex, updatedAt })
        }

        const remainingGroupIds = new Set<string>()
        for (const placement of placements) {
          if (!memberIdSet.has(placement.id) && placement.groupId !== undefined) {
            remainingGroupIds.add(placement.groupId)
          }
        }
        for (const existingGroup of groups) {
          if (!remainingGroupIds.has(existingGroup.id)) {
            await groupsStore.delete(existingGroup.id)
          }
        }

        createdId = id
        return true
      })

      return revision !== undefined ? createdId : undefined
    },

    async ungroup(projectId: string, groupId: string): Promise<boolean> {
      const revision = await commitEdit(projectId, async (tx, updatedAt) => {
        const groupsStore = tx.objectStore("groups")
        const group = await groupsStore.get(groupId)
        if (group?.projectId !== projectId) return false

        const placementsStore = tx.objectStore("placements")
        const placements = await placementsStore.index("projectOrder").getAll(keyPrefix(projectId))
        for (const placement of placements) {
          if (placement.groupId !== groupId) continue
          const next: Placement = { ...placement, updatedAt }
          delete next.groupId
          await placementsStore.put(next)
        }
        await groupsStore.delete(groupId)
        return true
      }, "skip")
      return revision !== undefined
    },

    async arrangeGroup(
      projectId: string,
      groupId: string,
      direction: GroupLayoutDirection,
    ): Promise<number | undefined> {
      return commitEdit(projectId, async (tx, updatedAt) => {
        await readProjectGroup(tx, projectId, groupId)
        const placementsStore = tx.objectStore("placements")
        const placements = await placementsStore.index("projectOrder").getAll(keyPrefix(projectId))
        const members = placements.filter((placement) => placement.groupId === groupId)
        if (members.length === 0) return false

        const arranged = layoutGroup(members, direction)
        const previousById = new Map(members.map((member) => [member.id, member]))
        let changed = false
        for (const next of arranged) {
          const previous = previousById.get(next.id)
          if (previous && !samePlacementGeometry(previous, next)) {
            await placementsStore.put({ ...next, updatedAt })
            changed = true
          }
        }
        return changed
      })
    },

    async updateGroupLabel(projectId: string, groupId: string, label: string): Promise<number | undefined> {
      const normalized = normalizeLabel(label)
      return commitEdit(projectId, async (tx) => {
        const group = await readProjectGroup(tx, projectId, groupId)
        if (group.label === normalized) return false
        await tx.objectStore("groups").put({ ...group, label: normalized })
        return true
      })
    },

    async updateGroupBorder(projectId: string, groupId: string, border: BorderStyle): Promise<number | undefined> {
      validateBorderStyle(border)
      return commitEdit(projectId, async (tx) => {
        const group = await readProjectGroup(tx, projectId, groupId)
        const current = group.border ?? defaultBorderStyle
        if (sameBorderStyle(current, border)) return false
        await tx.objectStore("groups").put({ ...group, border: { ...border } })
        return true
      })
    },

    async moveGroup(projectId: string, groupId: string, dx: number, dy: number): Promise<number | undefined> {
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
        throw new Error("Invalid placement geometry")
      }
      return commitEdit(projectId, async (tx, updatedAt) => {
        await readProjectGroup(tx, projectId, groupId)
        if (dx === 0 && dy === 0) return false

        const placementsStore = tx.objectStore("placements")
        const placements = await placementsStore.index("projectOrder").getAll(keyPrefix(projectId))
        const members = placements.filter((placement) => placement.groupId === groupId)
        if (members.length === 0) return false

        for (const member of members) {
          await placementsStore.put({ ...member, x: member.x + dx, y: member.y + dy, updatedAt })
        }
        return true
      })
    },

    async resizeGroup(
      projectId: string,
      groupId: string,
      members: readonly { id: string; x: number; y: number; width: number; height: number }[],
    ): Promise<number | undefined> {
      return commitEdit(projectId, async (tx, updatedAt) => {
        await readProjectGroup(tx, projectId, groupId)
        if (members.length === 0) return false

        const placementsStore = tx.objectStore("placements")
        const assetsStore = tx.objectStore("assets")
        const updates: Placement[] = []

        for (const entry of members) {
          const placement = await readProjectPlacement(tx, projectId, entry.id)
          if (placement.groupId !== groupId) throw new Error("Placement does not belong to group")

          const asset = await assetsStore.get([projectId, placement.assetId])
          if (!asset) throw new Error("Invalid placement reference")

          const next: Placement = {
            ...placement,
            x: entry.x,
            y: entry.y,
            width: entry.width,
            height: entry.height,
          }
          validatePlacementGeometry(next, asset)
          if (!samePlacementGeometry(placement, next)) {
            updates.push({ ...next, updatedAt })
          }
        }

        if (updates.length === 0) return false
        for (const updated of updates) {
          await placementsStore.put(updated)
        }
        return true
      })
    },

    async deleteGroup(projectId: string, groupId: string): Promise<boolean> {
      const revision = await commitEdit(projectId, async (tx, updatedAt) => {
        const groupsStore = tx.objectStore("groups")
        const group = await groupsStore.get(groupId)
        if (group?.projectId !== projectId) return false

        const placementsStore = tx.objectStore("placements")
        const placements = await placementsStore.index("projectOrder").getAll(keyPrefix(projectId))
        const members = placements.filter((placement) => placement.groupId === groupId)
        const assetIds = new Set(members.map((member) => member.assetId))

        for (const member of members) {
          await deletePlacementRecords(tx, member.id)
        }
        for (const assetId of assetIds) {
          const assetKey: [string, string] = [projectId, assetId]
          if (await placementsStore.index("asset").count(assetKey) === 0) {
            await tx.objectStore("assets").delete(assetKey)
          }
        }

        await groupsStore.delete(groupId)
        await cleanupProjectAfterPlacementRemoval(tx, projectId, updatedAt)
        return true
      }, "skip")
      return revision !== undefined
    },
  }
}
