import { renumberPlacements, type BorderStyle } from "@/entities/project"

import type { WriteTransaction } from "./commit-edit"

export function keyPrefix(id: string) {
  return IDBKeyRange.bound([id], [id, []], false, true)
}

export function sameBorderStyle(left: BorderStyle, right: BorderStyle) {
  if (left.enabled !== right.enabled) return false
  if (left.width !== right.width) return false
  return left.color.toUpperCase() === right.color.toUpperCase()
}

export async function readProjectPlacement(tx: WriteTransaction, projectId: string, placementId: string) {
  const placement = await tx.objectStore("placements").get(placementId)
  if (placement?.projectId !== projectId) throw new Error("Placement no longer exists")
  return placement
}

export async function readProjectGroup(tx: WriteTransaction, projectId: string, groupId: string) {
  const group = await tx.objectStore("groups").get(groupId)
  if (group?.projectId !== projectId) throw new Error("Image group no longer exists")
  return group
}

export async function deletePlacementRecords(tx: WriteTransaction, placementId: string) {
  await tx.objectStore("placements").delete(placementId)
}

export async function cleanupProjectAfterPlacementRemoval(
  tx: WriteTransaction,
  projectId: string,
  updatedAt: number,
): Promise<void> {
  const range = keyPrefix(projectId)
  const placementsStore = tx.objectStore("placements")
  const groupsStore = tx.objectStore("groups")
  const [placements, groups] = await Promise.all([
    placementsStore.index("projectOrder").getAll(range),
    groupsStore.index("projectOrder").getAll(range),
  ])

  const previousOrderById = new Map(placements.map((placement) => [placement.id, placement.registrationOrder]))
  for (const next of renumberPlacements(placements)) {
    if (previousOrderById.get(next.id) !== next.registrationOrder) {
      await placementsStore.put({ ...next, updatedAt })
    }
  }

  const activeGroupIds = new Set<string>()
  for (const placement of placements) {
    if (placement.groupId !== undefined) activeGroupIds.add(placement.groupId)
  }
  for (const group of groups) {
    if (!activeGroupIds.has(group.id)) {
      await groupsStore.delete(group.id)
    }
  }
}
