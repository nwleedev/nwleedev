import {
  createGroupResizeSnapshot,
  resizeGroupMembers,
  type GroupResizeHandle,
  type GroupResizeSnapshot,
  type Placement,
  type PlacementGeometry,
  type ProjectDocument,
  type SourceRect,
} from "@/entities/project"

export type PlacementSnapshot = {
  id: string
  x: number
  y: number
  width: number
  height: number
  crop?: SourceRect
}

export type MemoSnapshot = {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export type SceneSnapshot = {
  placements: ReadonlyMap<string, PlacementSnapshot>
  memos: ReadonlyMap<string, MemoSnapshot>
  groupSnapshots: ReadonlyMap<string, GroupResizeSnapshot>
  groupMemberIds: ReadonlyMap<string, readonly string[]>
}

export type ScenePreview = {
  placements: ReadonlyMap<string, PlacementSnapshot>
  memos: ReadonlyMap<string, MemoSnapshot>
}

export type SceneCommitDiff = {
  placementUpdates: { id: string; change: PlacementGeometry }[]
  memoMoves: { id: string; x: number; y: number }[]
  memoResizes: { id: string; width: number; height: number; dx: number; dy: number }[]
  groupResizes: {
    groupId: string
    members: { id: string; x: number; y: number; width: number; height: number }[]
  }[]
}

function toPlacementSnapshot(placement: Placement): PlacementSnapshot {
  return {
    id: placement.id,
    x: placement.x,
    y: placement.y,
    width: placement.width,
    height: placement.height,
    ...(placement.crop !== undefined ? { crop: { ...placement.crop } } : {}),
  }
}

function sameCrop(left: SourceRect | undefined, right: SourceRect | undefined): boolean {
  if (left === right) return true
  if (left === undefined || right === undefined) return false
  return (
    left.x === right.x &&
    left.y === right.y &&
    left.width === right.width &&
    left.height === right.height
  )
}

export function captureSceneSnapshot(
  document: ProjectDocument,
  ids: ReadonlySet<string>,
): SceneSnapshot {
  const placements = new Map<string, PlacementSnapshot>()
  const memos = new Map<string, MemoSnapshot>()
  const groupSnapshots = new Map<string, GroupResizeSnapshot>()
  const groupMemberIds = new Map<string, readonly string[]>()

  for (const group of document.groups ?? []) {
    if (!ids.has(group.id)) continue
    const members = document.placements.filter((placement) => placement.groupId === group.id)
    groupMemberIds.set(
      group.id,
      members.map((member) => member.id),
    )
    const groupSnapshot = createGroupResizeSnapshot(members)
    if (groupSnapshot !== undefined) {
      groupSnapshots.set(group.id, groupSnapshot)
    }
    for (const member of members) {
      placements.set(member.id, toPlacementSnapshot(member))
    }
  }

  for (const placement of document.placements) {
    if (!ids.has(placement.id) || placements.has(placement.id)) continue
    placements.set(placement.id, toPlacementSnapshot(placement))
  }

  for (const memo of document.memos) {
    if (!ids.has(memo.id)) continue
    if (memo.placementId === undefined && memo.x !== undefined && memo.y !== undefined) {
      memos.set(memo.id, {
        id: memo.id,
        x: memo.x,
        y: memo.y,
        width: memo.width,
        height: memo.height,
      })
    }
  }

  return {
    placements,
    memos,
    groupSnapshots,
    groupMemberIds,
  }
}

export function translateScenePreview(
  snapshot: SceneSnapshot,
  dx: number,
  dy: number,
): ScenePreview {
  const placements = new Map<string, PlacementSnapshot>()
  for (const [id, item] of snapshot.placements) {
    placements.set(id, {
      ...item,
      x: item.x + dx,
      y: item.y + dy,
      ...(item.crop !== undefined ? { crop: { ...item.crop } } : {}),
    })
  }

  const memos = new Map<string, MemoSnapshot>()
  for (const [id, item] of snapshot.memos) {
    memos.set(id, {
      ...item,
      x: item.x + dx,
      y: item.y + dy,
    })
  }

  return { placements, memos }
}

export function previewPlacementResize(
  snapshot: SceneSnapshot,
  placementId: string,
  nextFrame: PlacementSnapshot,
): ScenePreview {
  const placements = new Map<string, PlacementSnapshot>(snapshot.placements)
  placements.set(placementId, {
    ...nextFrame,
    id: placementId,
    ...(nextFrame.crop !== undefined ? { crop: { ...nextFrame.crop } } : {}),
  })
  return {
    placements,
    memos: new Map<string, MemoSnapshot>(snapshot.memos),
  }
}

export function previewMemoResize(
  snapshot: SceneSnapshot,
  memoId: string,
  nextFrame: MemoSnapshot,
): ScenePreview {
  const memos = new Map<string, MemoSnapshot>(snapshot.memos)
  memos.set(memoId, {
    ...nextFrame,
    id: memoId,
  })
  return {
    placements: new Map<string, PlacementSnapshot>(snapshot.placements),
    memos,
  }
}

export function previewGroupResize(
  snapshot: SceneSnapshot,
  groupId: string,
  handle: GroupResizeHandle,
  delta: { x: number; y: number },
): ScenePreview {
  const placements = new Map<string, PlacementSnapshot>(snapshot.placements)
  const groupSnapshot = snapshot.groupSnapshots.get(groupId)
  if (groupSnapshot !== undefined) {
    const resizedMembers = resizeGroupMembers(groupSnapshot, handle, delta)
    for (const member of resizedMembers) {
      placements.set(member.id, toPlacementSnapshot(member))
    }
  }
  return {
    placements,
    memos: new Map<string, MemoSnapshot>(snapshot.memos),
  }
}

export function buildCommitDiff(
  snapshot: SceneSnapshot,
  preview: ScenePreview,
  resizedGroupId?: string,
): SceneCommitDiff {
  const placementUpdates: { id: string; change: PlacementGeometry }[] = []
  const memoMoves: { id: string; x: number; y: number }[] = []
  const memoResizes: { id: string; width: number; height: number; dx: number; dy: number }[] = []
  const groupResizes: {
    groupId: string
    members: { id: string; x: number; y: number; width: number; height: number }[]
  }[] = []

  const resizedGroupMemberIds = new Set<string>()
  if (resizedGroupId !== undefined) {
    const memberIds = snapshot.groupMemberIds.get(resizedGroupId) ?? []
    const members: { id: string; x: number; y: number; width: number; height: number }[] = []
    let groupChanged = false
    for (const memberId of memberIds) {
      resizedGroupMemberIds.add(memberId)
      const before = snapshot.placements.get(memberId)
      const after = preview.placements.get(memberId)
      if (after === undefined) continue
      members.push({
        id: memberId,
        x: after.x,
        y: after.y,
        width: after.width,
        height: after.height,
      })
      if (
        before === undefined ||
        before.x !== after.x ||
        before.y !== after.y ||
        before.width !== after.width ||
        before.height !== after.height
      ) {
        groupChanged = true
      }
    }
    if (groupChanged && members.length > 0) {
      groupResizes.push({ groupId: resizedGroupId, members })
    }
  }

  for (const [id, after] of preview.placements) {
    if (resizedGroupMemberIds.has(id)) continue
    const before = snapshot.placements.get(id)
    if (before === undefined) continue
    const dx = after.x - before.x
    const dy = after.y - before.y
    const posChanged = dx !== 0 || dy !== 0
    const sizeChanged = after.width !== before.width || after.height !== before.height
    const cropChanged = !sameCrop(before.crop, after.crop)
    if (!posChanged && !sizeChanged && !cropChanged) continue
    if (cropChanged && after.crop !== undefined) {
      placementUpdates.push({
        id,
        change: {
          kind: "crop",
          crop: { ...after.crop },
          width: after.width,
          height: after.height,
          dx,
          dy,
        },
      })
    } else if (cropChanged && after.crop === undefined) {
      placementUpdates.push({
        id,
        change: {
          kind: "restore",
          size: { width: after.width, height: after.height },
        },
      })
    } else if (sizeChanged) {
      const widthChanged = after.width !== before.width
      const heightChanged = after.height !== before.height
      const sizePatch = widthChanged
        ? (heightChanged ? { width: after.width, height: after.height } : { width: after.width })
        : { height: after.height }
      placementUpdates.push({
        id,
        change: {
          kind: "size",
          ...sizePatch,
          dx,
          dy,
        },
      })
    } else {
      placementUpdates.push({
        id,
        change: {
          kind: "position",
          x: after.x,
          y: after.y,
        },
      })
    }
  }

  for (const [id, after] of preview.memos) {
    const before = snapshot.memos.get(id)
    if (before === undefined) continue
    const dx = after.x - before.x
    const dy = after.y - before.y
    const posChanged = dx !== 0 || dy !== 0
    const sizeChanged = after.width !== before.width || after.height !== before.height
    if (!posChanged && !sizeChanged) continue
    if (sizeChanged) {
      memoResizes.push({
        id,
        width: after.width,
        height: after.height,
        dx,
        dy,
      })
    } else {
      memoMoves.push({
        id,
        x: after.x,
        y: after.y,
      })
    }
  }

  return {
    placementUpdates,
    memoMoves,
    memoResizes,
    groupResizes,
  }
}
