import { resolveBorderStyle } from "./border-geometry"
import { applyPlacementDimension } from "./dimension-edit"
import {
  applyPlacementGeometry,
  moveMemo as applyMoveMemo,
  resizeMemo,
  samePlacementGeometry,
  validateSize,
  type ChangedSize,
  type PlacementGeometry,
} from "./geometry"
import { arrangeGroup as layoutGroup } from "./group-layout"
import type { ProjectDocument } from "./project"
import {
  defaultBorderStyle,
  defaultMemoBackgroundColor,
  defaultOpacity,
  type Asset,
  type BorderStyle,
  type GroupLayoutDirection,
  type ImageGroup,
  type Memo,
  type MemoUpdate,
  type Placement,
} from "./records"
import { normalizeLabel, renumberPlacements } from "./registration-order"

export type GroupMemberResize = {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export type MemoMoveChange = {
  id: string
  x: number
  y: number
}

export type MemoSizeChange = {
  id: string
  width: number
  height: number
  x?: number
  y?: number
}

export type SceneCommitInput = {
  placements?: readonly { id: string; change: PlacementGeometry }[]
  groupResizes?: readonly { groupId: string; members: readonly GroupMemberResize[] }[]
  memoMoves?: readonly MemoMoveChange[]
  memoSizes?: readonly MemoSizeChange[]
}

export type DeleteObjectsInput = {
  groupIds?: readonly string[]
  placementIds?: readonly string[]
  memoIds?: readonly string[]
}

export type DocumentMutation =
  | { kind: "updatePlacement"; id: string; change: PlacementGeometry }
  | { kind: "updatePlacementsBatch"; updates: readonly { id: string; change: PlacementGeometry }[] }
  | { kind: "updatePlacementLabel"; id: string; label: string }
  | { kind: "updatePlacementBorder"; id: string; border: BorderStyle }
  | { kind: "updatePlacementQuality"; id: string; quality: number }
  | { kind: "updatePlacementOpacity"; id: string; opacity: number }
  | { kind: "createGroup"; group: ImageGroup; placementIds: readonly string[] }
  | { kind: "ungroup"; groupId: string }
  | { kind: "arrangeGroup"; groupId: string; direction: GroupLayoutDirection }
  | { kind: "updateGroupLabel"; groupId: string; label: string }
  | { kind: "updateGroupBorder"; groupId: string; border: BorderStyle }
  | { kind: "resizeGroup"; groupId: string; members: readonly GroupMemberResize[] }
  | { kind: "createMemo"; memo: Memo }
  | { kind: "moveMemo"; id: string; x: number; y: number }
  | { kind: "updateMemoSize"; id: string; size: ChangedSize & { dx?: number; dy?: number } }
  | { kind: "updateMemoFontSize"; id: string; fontSize: number }
  | { kind: "updateMemoBackgroundColor"; id: string; backgroundColor: string }
  | {
      kind: "pasteEntries"
      placements: readonly Placement[]
      groups: readonly ImageGroup[]
      memos: readonly Memo[]
      memoUpdates?: readonly MemoUpdate[]
    }
  | { kind: "commitScene"; changes: SceneCommitInput }
  | { kind: "deleteObjects"; targets: DeleteObjectsInput }

export type TransientDraft =
  | { kind: "placementBorderColor"; id: string; color: string }
  | { kind: "groupBorderColor"; id: string; color: string }
  | { kind: "memoBackgroundColor"; id: string; color: string }

function sameBorderStyle(left: BorderStyle, right: BorderStyle): boolean {
  if (left.enabled !== right.enabled) return false
  if (left.width !== right.width) return false
  return left.color.toUpperCase() === right.color.toUpperCase()
}

function sameMemoFrame(left: Memo, right: Memo): boolean {
  const samePosition = (left.x === right.x) && (left.y === right.y)
  const sameSize = (left.width === right.width) && (left.height === right.height)
  return samePosition && sameSize
}

function clonePlacementRecord(placement: Placement): Placement {
  return {
    ...placement,
    ...(placement.crop !== undefined ? { crop: { ...placement.crop } } : {}),
    ...(placement.border !== undefined ? { border: { ...placement.border } } : {}),
  }
}

function cloneGroupRecord(group: ImageGroup): ImageGroup {
  return {
    ...group,
    ...(group.border !== undefined ? { border: { ...group.border } } : {}),
  }
}

function omitGroupId(placement: Placement): Placement {
  const next: Placement = { ...placement }
  delete next.groupId
  return next
}

function memoUpdateKey(update: MemoUpdate): string {
  return `${update.memoId}:${update.updateId}`
}

function applyPlacementChange(
  placement: Placement,
  change: PlacementGeometry,
  assetsById: ReadonlyMap<string, Asset>,
): Placement {
  if (change.kind === "dimension") {
    const asset = assetsById.get(placement.assetId)
    if (!asset) return placement
    return applyPlacementDimension(placement, asset, change)
  }
  return applyPlacementGeometry(placement, change)
}

function applyPlacementBatch(
  document: ProjectDocument,
  updates: readonly { id: string; change: PlacementGeometry }[],
): ProjectDocument {
  if (updates.length === 0) return document
  const assetsById = new Map(document.assets.map((asset) => [asset.id, asset]))
  const currentById = new Map(document.placements.map((placement) => [placement.id, placement]))
  let changed = false

  for (const { id, change } of updates) {
    const current = currentById.get(id)
    if (!current) continue
    const next = applyPlacementChange(current, change, assetsById)
    if (!samePlacementGeometry(current, next)) {
      currentById.set(id, next)
      changed = true
    }
  }

  if (!changed) return document
  return {
    ...document,
    placements: document.placements.map((placement) => currentById.get(placement.id) ?? placement),
  }
}

function applyGroupResize(
  document: ProjectDocument,
  groupId: string,
  members: readonly GroupMemberResize[],
): ProjectDocument {
  if (members.length === 0) return document
  const resizeById = new Map(members.map((member) => [member.id, member]))
  let changed = false
  const nextPlacements = document.placements.map((placement) => {
    if (placement.groupId !== groupId) return placement
    const target = resizeById.get(placement.id)
    if (!target) return placement
    const next: Placement = {
      ...placement,
      x: target.x,
      y: target.y,
      width: target.width,
      height: target.height,
    }
    if (samePlacementGeometry(placement, next)) return placement
    changed = true
    return next
  })

  if (!changed) return document
  return { ...document, placements: nextPlacements }
}

function applyMemoMoves(
  document: ProjectDocument,
  moves: readonly MemoMoveChange[],
): ProjectDocument {
  if (moves.length === 0) return document
  const moveById = new Map(moves.map((move) => [move.id, move]))
  let changed = false
  const nextMemos = document.memos.map((memo) => {
    const move = moveById.get(memo.id)
    if (!move) return memo
    const moved = applyMoveMemo(memo, move.x, move.y)
    if ((moved.x === memo.x) && (moved.y === memo.y)) return memo
    changed = true
    return moved
  })

  if (!changed) return document
  return { ...document, memos: nextMemos }
}

function applyMemoSizes(
  document: ProjectDocument,
  sizes: readonly MemoSizeChange[],
): ProjectDocument {
  if (sizes.length === 0) return document
  const sizeById = new Map(sizes.map((size) => [size.id, size]))
  let changed = false
  const nextMemos = document.memos.map((memo) => {
    const size = sizeById.get(memo.id)
    if (!size) return memo
    if ((size.x !== undefined) && (!Number.isFinite(size.x))) throw new Error("Invalid memo position")
    if ((size.y !== undefined) && (!Number.isFinite(size.y))) throw new Error("Invalid memo position")
    const next: Memo = {
      ...memo,
      width: size.width,
      height: size.height,
      ...(size.x !== undefined ? { x: size.x } : {}),
      ...(size.y !== undefined ? { y: size.y } : {}),
    }
    validateSize(next)
    if (sameMemoFrame(memo, next)) return memo
    changed = true
    return next
  })

  if (!changed) return document
  return { ...document, memos: nextMemos }
}

function applyCreateGroup(
  document: ProjectDocument,
  group: ImageGroup,
  placementIds: readonly string[],
): ProjectDocument {
  const targetIds = new Set(placementIds)
  let matched = 0
  const nextPlacements = document.placements.map((placement) => {
    if (!targetIds.has(placement.id)) return placement
    matched += 1
    return { ...placement, groupId: group.id, zIndex: group.zIndex }
  })

  if (matched === 0) return document

  const activeGroupIds = new Set<string>()
  for (const placement of nextPlacements) {
    if (placement.groupId !== undefined) activeGroupIds.add(placement.groupId)
  }

  const existingGroups = document.groups ?? []
  const keptGroups = existingGroups.filter((item) => {
    const isOther = item.id !== group.id
    return isOther && activeGroupIds.has(item.id)
  })

  return {
    ...document,
    groups: [...keptGroups, cloneGroupRecord(group)],
    placements: nextPlacements,
  }
}

function applyUngroup(document: ProjectDocument, groupId: string): ProjectDocument {
  const currentGroups = document.groups ?? []
  const nextGroups = currentGroups.filter((group) => group.id !== groupId)
  let placementsChanged = false
  const nextPlacements = document.placements.map((placement) => {
    if (placement.groupId !== groupId) return placement
    placementsChanged = true
    return omitGroupId(placement)
  })

  const groupsChanged = nextGroups.length !== currentGroups.length
  if ((!groupsChanged) && (!placementsChanged)) return document
  return {
    ...document,
    groups: groupsChanged ? nextGroups : document.groups,
    placements: placementsChanged ? nextPlacements : document.placements,
  }
}

function applyArrangeGroup(
  document: ProjectDocument,
  groupId: string,
  direction: GroupLayoutDirection,
): ProjectDocument {
  const members = document.placements.filter((placement) => placement.groupId === groupId)
  if (members.length === 0) return document
  const arranged = layoutGroup(members, direction)
  const arrangedById = new Map(arranged.map((member) => [member.id, member]))
  let changed = false
  const nextPlacements = document.placements.map((placement) => {
    const next = arrangedById.get(placement.id)
    if (!next) return placement
    if (samePlacementGeometry(placement, next)) return placement
    changed = true
    return next
  })

  if (!changed) return document
  return { ...document, placements: nextPlacements }
}

function applyPasteEntries(
  document: ProjectDocument,
  placements: readonly Placement[],
  groups: readonly ImageGroup[],
  memos: readonly Memo[],
  memoUpdates: readonly MemoUpdate[],
): ProjectDocument {
  const currentGroups = document.groups ?? []
  const existingGroupIds = new Set(currentGroups.map((group) => group.id))
  const existingPlacementIds = new Set(document.placements.map((placement) => placement.id))
  const existingMemoIds = new Set(document.memos.map((memo) => memo.id))
  const existingUpdateKeys = new Set(document.memoUpdates.map(memoUpdateKey))

  const addedGroups = groups
    .filter((group) => !existingGroupIds.has(group.id))
    .map(cloneGroupRecord)
  const addedPlacements = placements
    .filter((placement) => !existingPlacementIds.has(placement.id))
    .map(clonePlacementRecord)
  const addedMemos = memos
    .filter((memo) => !existingMemoIds.has(memo.id))
    .map((memo) => ({
      ...memo,
      projectId: memo.projectId ?? document.project.id,
      zIndex: memo.zIndex ?? 0,
    }))
  const addedMemoUpdates = memoUpdates.filter((update) => !existingUpdateKeys.has(memoUpdateKey(update)))

  const hasGroupOrPlacement = (addedGroups.length > 0) || (addedPlacements.length > 0)
  const hasMemoOrUpdate = (addedMemos.length > 0) || (addedMemoUpdates.length > 0)
  if ((!hasGroupOrPlacement) && (!hasMemoOrUpdate)) return document

  return {
    ...document,
    groups: addedGroups.length > 0 ? [...currentGroups, ...addedGroups] : document.groups,
    placements: addedPlacements.length > 0 ? [...document.placements, ...addedPlacements] : document.placements,
    memos: addedMemos.length > 0 ? [...document.memos, ...addedMemos] : document.memos,
    memoUpdates: addedMemoUpdates.length > 0 ? [...document.memoUpdates, ...addedMemoUpdates] : document.memoUpdates,
  }
}

function applyCommitScene(document: ProjectDocument, changes: SceneCommitInput): ProjectDocument {
  let next = document
  if (changes.placements !== undefined) {
    next = applyPlacementBatch(next, changes.placements)
  }
  if (changes.groupResizes !== undefined) {
    for (const resize of changes.groupResizes) {
      next = applyGroupResize(next, resize.groupId, resize.members)
    }
  }
  if (changes.memoMoves !== undefined) {
    next = applyMemoMoves(next, changes.memoMoves)
  }
  if (changes.memoSizes !== undefined) {
    next = applyMemoSizes(next, changes.memoSizes)
  }
  return next
}

function applyDeleteObjects(document: ProjectDocument, targets: DeleteObjectsInput): ProjectDocument {
  const targetGroupIds = new Set(targets.groupIds ?? [])
  const targetPlacementIds = new Set(targets.placementIds ?? [])
  const targetMemoIds = new Set(targets.memoIds ?? [])

  const hasGroupOrPlacementTarget = (targetGroupIds.size > 0) || (targetPlacementIds.size > 0)
  if ((!hasGroupOrPlacementTarget) && (targetMemoIds.size === 0)) return document

  const remainingPlacements = document.placements.filter((placement) => {
    const matchesPlacement = targetPlacementIds.has(placement.id)
    const matchesGroup = (placement.groupId !== undefined) && targetGroupIds.has(placement.groupId)
    return !(matchesPlacement || matchesGroup)
  })
  const placementsRemoved = remainingPlacements.length !== document.placements.length
  const nextPlacements = placementsRemoved ? renumberPlacements(remainingPlacements) : document.placements

  const currentGroups = document.groups ?? []
  const shouldPruneGroups = placementsRemoved || (targetGroupIds.size > 0)
  let nextGroups = currentGroups
  if (shouldPruneGroups) {
    const activeGroupIds = new Set<string>()
    for (const placement of nextPlacements) {
      if (placement.groupId !== undefined) activeGroupIds.add(placement.groupId)
    }
    nextGroups = currentGroups.filter((group) => (!targetGroupIds.has(group.id)) && activeGroupIds.has(group.id))
  }
  const groupsChanged = nextGroups.length !== currentGroups.length

  const nextMemos = document.memos.filter((memo) => !targetMemoIds.has(memo.id))
  const memosRemoved = nextMemos.length !== document.memos.length
  const nextMemoUpdates = memosRemoved
    ? document.memoUpdates.filter((update) => !targetMemoIds.has(update.memoId))
    : document.memoUpdates

  const changedPlacementOrGroup = placementsRemoved || groupsChanged
  if ((!changedPlacementOrGroup) && (!memosRemoved)) return document

  return {
    ...document,
    placements: nextPlacements,
    groups: groupsChanged ? nextGroups : document.groups,
    memos: memosRemoved ? nextMemos : document.memos,
    memoUpdates: memosRemoved ? nextMemoUpdates : document.memoUpdates,
  }
}

export function applyDocumentMutation(
  document: ProjectDocument,
  mutation: DocumentMutation,
): ProjectDocument {
  switch (mutation.kind) {
    case "updatePlacement":
      return applyPlacementBatch(document, [{ id: mutation.id, change: mutation.change }])

    case "updatePlacementsBatch":
      return applyPlacementBatch(document, mutation.updates)

    case "updatePlacementLabel": {
      const normalized = normalizeLabel(mutation.label)
      let changed = false
      const nextPlacements = document.placements.map((placement) => {
        if (placement.id !== mutation.id) return placement
        if (placement.label === normalized) return placement
        changed = true
        return { ...placement, label: normalized }
      })
      return changed ? { ...document, placements: nextPlacements } : document
    }

    case "updatePlacementBorder": {
      let changed = false
      const nextPlacements = document.placements.map((placement) => {
        if (placement.id !== mutation.id) return placement
        const current = placement.border ?? defaultBorderStyle
        if (sameBorderStyle(current, mutation.border)) return placement
        changed = true
        return { ...placement, border: { ...mutation.border } }
      })
      return changed ? { ...document, placements: nextPlacements } : document
    }

    case "updatePlacementQuality": {
      let changed = false
      const nextPlacements = document.placements.map((placement) => {
        if (placement.id !== mutation.id) return placement
        if (placement.quality === mutation.quality) return placement
        changed = true
        return { ...placement, quality: mutation.quality }
      })
      return changed ? { ...document, placements: nextPlacements } : document
    }

    case "updatePlacementOpacity": {
      let changed = false
      const nextPlacements = document.placements.map((placement) => {
        if (placement.id !== mutation.id) return placement
        const current = placement.opacity ?? defaultOpacity
        if (current === mutation.opacity) return placement
        changed = true
        return { ...placement, opacity: mutation.opacity }
      })
      return changed ? { ...document, placements: nextPlacements } : document
    }

    case "createGroup":
      return applyCreateGroup(document, mutation.group, mutation.placementIds)

    case "ungroup":
      return applyUngroup(document, mutation.groupId)

    case "arrangeGroup":
      return applyArrangeGroup(document, mutation.groupId, mutation.direction)

    case "updateGroupLabel": {
      const normalized = normalizeLabel(mutation.label)
      const currentGroups = document.groups ?? []
      let changed = false
      const nextGroups = currentGroups.map((group) => {
        if (group.id !== mutation.groupId) return group
        if (group.label === normalized) return group
        changed = true
        return { ...group, label: normalized }
      })
      return changed ? { ...document, groups: nextGroups } : document
    }

    case "updateGroupBorder": {
      const currentGroups = document.groups ?? []
      let changed = false
      const nextGroups = currentGroups.map((group) => {
        if (group.id !== mutation.groupId) return group
        const current = group.border ?? defaultBorderStyle
        if (sameBorderStyle(current, mutation.border)) return group
        changed = true
        return { ...group, border: { ...mutation.border } }
      })
      return changed ? { ...document, groups: nextGroups } : document
    }

    case "resizeGroup":
      return applyGroupResize(document, mutation.groupId, mutation.members)

    case "createMemo": {
      const exists = document.memos.some((memo) => memo.id === mutation.memo.id)
      if (exists) return document
      return { ...document, memos: [...document.memos, { ...mutation.memo }] }
    }

    case "moveMemo":
      return applyMemoMoves(document, [{ id: mutation.id, x: mutation.x, y: mutation.y }])

    case "updateMemoSize": {
      let changed = false
      const nextMemos = document.memos.map((memo) => {
        if (memo.id !== mutation.id) return memo
        const resized = resizeMemo(memo, mutation.size)
        if (sameMemoFrame(memo, resized)) return memo
        changed = true
        return resized
      })
      return changed ? { ...document, memos: nextMemos } : document
    }

    case "updateMemoFontSize": {
      let changed = false
      const nextMemos = document.memos.map((memo) => {
        if (memo.id !== mutation.id) return memo
        if (memo.fontSize === mutation.fontSize) return memo
        changed = true
        return { ...memo, fontSize: mutation.fontSize }
      })
      return changed ? { ...document, memos: nextMemos } : document
    }

    case "updateMemoBackgroundColor": {
      const targetColor = mutation.backgroundColor.toUpperCase()
      let changed = false
      const nextMemos = document.memos.map((memo) => {
        if (memo.id !== mutation.id) return memo
        const currentColor = (memo.backgroundColor ?? defaultMemoBackgroundColor).toUpperCase()
        if (currentColor === targetColor) return memo
        changed = true
        return { ...memo, backgroundColor: mutation.backgroundColor }
      })
      return changed ? { ...document, memos: nextMemos } : document
    }

    case "pasteEntries":
      return applyPasteEntries(
        document,
        mutation.placements,
        mutation.groups,
        mutation.memos,
        mutation.memoUpdates ?? [],
      )

    case "commitScene":
      return applyCommitScene(document, mutation.changes)

    case "deleteObjects":
      return applyDeleteObjects(document, mutation.targets)
  }
}

export function applyTransientDrafts(
  document: ProjectDocument,
  drafts: ReadonlyMap<string, TransientDraft>,
): ProjectDocument {
  if (drafts.size === 0) return document

  const placementBorderColors = new Map<string, string>()
  const groupBorderColors = new Map<string, string>()
  const memoBackgroundColors = new Map<string, string>()

  for (const draft of drafts.values()) {
    if (draft.kind === "placementBorderColor") {
      placementBorderColors.set(draft.id, draft.color)
    } else if (draft.kind === "groupBorderColor") {
      groupBorderColors.set(draft.id, draft.color)
    } else {
      memoBackgroundColors.set(draft.id, draft.color)
    }
  }

  let placementsChanged = false
  let nextPlacements = document.placements
  if (placementBorderColors.size > 0) {
    nextPlacements = document.placements.map((placement) => {
      const color = placementBorderColors.get(placement.id)
      if (color === undefined) return placement
      const current = resolveBorderStyle(placement.border)
      if ((placement.border !== undefined) && (current.color === color)) return placement
      placementsChanged = true
      return { ...placement, border: { ...current, color } }
    })
  }

  let groupsChanged = false
  let nextGroups = document.groups
  if ((groupBorderColors.size > 0) && (document.groups !== undefined)) {
    nextGroups = document.groups.map((group) => {
      const color = groupBorderColors.get(group.id)
      if (color === undefined) return group
      const current = resolveBorderStyle(group.border)
      if ((group.border !== undefined) && (current.color === color)) return group
      groupsChanged = true
      return { ...group, border: { ...current, color } }
    })
  }

  let memosChanged = false
  let nextMemos = document.memos
  if (memoBackgroundColors.size > 0) {
    nextMemos = document.memos.map((memo) => {
      const color = memoBackgroundColors.get(memo.id)
      if (color === undefined) return memo
      if (memo.backgroundColor === color) return memo
      memosChanged = true
      return { ...memo, backgroundColor: color }
    })
  }

  const changedPlacementOrGroup = placementsChanged || groupsChanged
  if ((!changedPlacementOrGroup) && (!memosChanged)) return document

  return {
    ...document,
    placements: placementsChanged ? nextPlacements : document.placements,
    groups: groupsChanged ? nextGroups : document.groups,
    memos: memosChanged ? nextMemos : document.memos,
  }
}
