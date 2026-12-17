import type { ProjectDocument } from "@/entities/project"

export type Selection = string

export type SelectionTargetKind = "placement" | "group" | "memo"

export type SelectionState = {
  ids: ReadonlySet<string>
  primaryId?: string
  touchMultiSelect: boolean
}

export const emptySelection: SelectionState = {
  ids: new Set(),
  primaryId: undefined,
  touchMultiSelect: false,
}

function lastSelectedId(ids: ReadonlySet<string>): string | undefined {
  let last: string | undefined
  for (const id of ids) {
    last = id
  }
  return last
}

export function selectSingle(id: string): SelectionState {
  return {
    ids: new Set([id]),
    primaryId: id,
    touchMultiSelect: false,
  }
}

export function toggleSelection(
  current: SelectionState,
  id: string,
  touchMultiSelect?: boolean,
): SelectionState {
  const nextIds = new Set(current.ids)
  const nextTouchMultiSelect = touchMultiSelect ?? current.touchMultiSelect
  if (nextIds.has(id)) {
    nextIds.delete(id)
    const primaryId =
      current.primaryId !== undefined && nextIds.has(current.primaryId)
        ? current.primaryId
        : lastSelectedId(nextIds)
    return {
      ids: nextIds,
      primaryId,
      touchMultiSelect: nextTouchMultiSelect,
    }
  }
  nextIds.add(id)
  return {
    ids: nextIds,
    primaryId: id,
    touchMultiSelect: nextTouchMultiSelect,
  }
}

export function setSelectionIds(
  ids: Iterable<string>,
  touchMultiSelect = false,
): SelectionState {
  const nextIds = new Set(ids)
  return {
    ids: nextIds,
    primaryId: lastSelectedId(nextIds),
    touchMultiSelect,
  }
}

export function clearSelection(): SelectionState {
  return {
    ids: new Set(),
    primaryId: undefined,
    touchMultiSelect: false,
  }
}

export function resolvePrimarySelection(state: SelectionState): string | undefined {
  if (state.primaryId !== undefined && state.ids.has(state.primaryId)) {
    return state.primaryId
  }
  return lastSelectedId(state.ids)
}

export function resolveSelectionTarget(
  document: ProjectDocument,
  id: string | undefined,
): { kind: SelectionTargetKind; id: string } | undefined {
  if (id === undefined) return undefined
  for (const group of document.groups ?? []) {
    if (group.id === id) return { kind: "group", id }
  }
  for (const placement of document.placements) {
    if (placement.id === id) return { kind: "placement", id }
  }
  for (const memo of document.memos) {
    if (memo.id === id) return { kind: "memo", id }
  }
  return undefined
}

export function resolveSelectionTargetsForMove(
  document: ProjectDocument,
  ids: ReadonlySet<string>,
): { placementIds: string[]; groupIds: string[]; memoIds: string[] } {
  const selectedGroupIds = new Set<string>()
  const groupIds: string[] = []
  for (const group of document.groups ?? []) {
    if (!ids.has(group.id)) continue
    selectedGroupIds.add(group.id)
    groupIds.push(group.id)
  }

  const placementIds: string[] = []
  for (const placement of document.placements) {
    if (!ids.has(placement.id)) continue
    if (placement.groupId !== undefined && selectedGroupIds.has(placement.groupId)) continue
    placementIds.push(placement.id)
  }

  const memoIds: string[] = []
  for (const memo of document.memos) {
    if (!ids.has(memo.id)) continue
    if (memo.placementId === undefined && memo.x !== undefined && memo.y !== undefined) {
      memoIds.push(memo.id)
    }
  }

  return { placementIds, groupIds, memoIds }
}
