import type { ImageGroup, Memo, Placement } from "./records"

export type SceneEntry =
  | { kind: "placement"; id: string; zIndex: number }
  | { kind: "group"; id: string; zIndex: number; memberIds: readonly string[] }
  | { kind: "memo"; id: string; zIndex: number }

const kindRank: Record<SceneEntry["kind"], number> = {
  group: 0,
  placement: 1,
  memo: 2,
}

function compareIds(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

export function buildSceneOrder(
  placements: readonly Placement[],
  groups: readonly ImageGroup[],
  memos: readonly Memo[],
): SceneEntry[] {
  const membersByGroup = new Map<string, Placement[]>()
  const entries: SceneEntry[] = []

  for (const placement of placements) {
    if (placement.groupId === undefined) {
      entries.push({ kind: "placement", id: placement.id, zIndex: placement.zIndex })
      continue
    }
    const members = membersByGroup.get(placement.groupId)
    if (members) {
      members.push(placement)
    } else {
      membersByGroup.set(placement.groupId, [placement])
    }
  }

  for (const group of groups) {
    const members = membersByGroup.get(group.id) ?? []
    const memberIds = [...members]
      .sort((left, right) => {
        const zDifference = left.zIndex - right.zIndex
        return zDifference !== 0 ? zDifference : compareIds(left.id, right.id)
      })
      .map(({ id }) => id)
    entries.push({ kind: "group", id: group.id, zIndex: group.zIndex, memberIds })
  }

  for (const memo of memos) {
    if (memo.placementId === undefined && memo.x !== undefined && memo.y !== undefined) {
      entries.push({ kind: "memo", id: memo.id, zIndex: memo.zIndex ?? 0 })
    }
  }

  return entries.sort((left, right) => {
    const zDifference = left.zIndex - right.zIndex
    if (zDifference !== 0) return zDifference
    const kindDifference = kindRank[left.kind] - kindRank[right.kind]
    if (kindDifference !== 0) return kindDifference
    return compareIds(left.id, right.id)
  })
}

export function nextSceneZIndex(
  placements: readonly Placement[],
  groups: readonly ImageGroup[],
  memos: readonly Memo[],
): number {
  let maxZIndex = -1
  for (const placement of placements) {
    if (placement.zIndex > maxZIndex) maxZIndex = placement.zIndex
  }
  for (const group of groups) {
    if (group.zIndex > maxZIndex) maxZIndex = group.zIndex
  }
  for (const memo of memos) {
    if (memo.zIndex !== undefined && memo.zIndex > maxZIndex) maxZIndex = memo.zIndex
  }
  return maxZIndex + 1
}

export function syncGroupMemberZOrder(
  placements: readonly Placement[],
  groups: readonly ImageGroup[],
): Placement[] {
  const groupZIndex = new Map(groups.map((group) => [group.id, group.zIndex]))
  return placements.map((placement) => {
    if (placement.groupId === undefined) return placement
    const zIndex = groupZIndex.get(placement.groupId)
    if (zIndex === undefined || placement.zIndex === zIndex) return placement
    return { ...placement, zIndex }
  })
}
