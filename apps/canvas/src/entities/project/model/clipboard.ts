import { outsideBadgeRect } from "./border-geometry"
import { attachedMemoRect, type Rect } from "./geometry"
import { unionRects } from "./group-layout"
import type { ImageGroup, Memo, Placement } from "./records"
import {
  nextGroupOrder,
  nextRegistrationOrder,
  resolvePlacementBadgeLabel,
} from "./registration-order"

export const pasteCascadeScreenStep = 24

export type ClipboardSnapshot = {
  placements: readonly Placement[]
  groups: readonly ImageGroup[]
  memos: readonly Memo[]
  sourceBounds: Rect
}

export type PasteResult = {
  placements: Placement[]
  groups: ImageGroup[]
  memos: Memo[]
  pastedBounds: Rect
}

function clonePlacement(placement: Placement): Placement {
  return {
    ...placement,
    ...(placement.crop !== undefined ? { crop: { ...placement.crop } } : {}),
    ...(placement.border !== undefined ? { border: { ...placement.border } } : {}),
  }
}

function cloneGroup(group: ImageGroup): ImageGroup {
  return {
    ...group,
    ...(group.border !== undefined ? { border: { ...group.border } } : {}),
  }
}

function cloneMemo(memo: Memo): Memo {
  return { ...memo }
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  )
}

function resolveMemoBounds(memo: Memo, placementMap: Map<string, Placement>): Rect | undefined {
  if (memo.placementId !== undefined) {
    const host = placementMap.get(memo.placementId)
    if (host !== undefined) {
      return attachedMemoRect(host, memo)
    }
  }
  if (memo.x !== undefined && memo.y !== undefined) {
    return { x: memo.x, y: memo.y, width: memo.width, height: memo.height }
  }
  return undefined
}

export function createClipboardSnapshot(
  placements: readonly Placement[],
  groups: readonly ImageGroup[],
  memos: readonly Memo[],
): ClipboardSnapshot | undefined {
  if (placements.length === 0 && groups.length === 0 && memos.length === 0) {
    return undefined
  }
  const clonedPlacements = placements.map(clonePlacement)
  const clonedGroups = groups.map(cloneGroup)
  const clonedMemos = memos.map(cloneMemo)

  const placementMap = new Map<string, Placement>()
  const rects: Rect[] = []

  for (const placement of clonedPlacements) {
    placementMap.set(placement.id, placement)
    rects.push(
      { x: placement.x, y: placement.y, width: placement.width, height: placement.height },
      outsideBadgeRect(placement, resolvePlacementBadgeLabel(placement)),
    )
  }

  for (const memo of clonedMemos) {
    const bounds = resolveMemoBounds(memo, placementMap)
    if (bounds !== undefined) {
      rects.push(bounds)
    }
  }

  const sourceBounds = unionRects(rects)
  if (sourceBounds === undefined) {
    return undefined
  }

  return {
    placements: clonedPlacements,
    groups: clonedGroups,
    memos: clonedMemos,
    sourceBounds,
  }
}

function wrapPositionInViewport(
  targetPos: number,
  size: number,
  viewPos: number,
  viewSize: number,
): number {
  if (size >= viewSize) {
    return viewPos + (viewSize - size) / 2
  }
  const minPos = viewPos
  const maxPos = viewPos + viewSize - size
  if (targetPos >= minPos && targetPos <= maxPos) {
    return targetPos
  }
  const slack = maxPos - minPos
  const wrappedOffset = (((targetPos - minPos) % slack) + slack) % slack
  return minPos + wrappedOffset
}

export function computePasteDelta(
  sourceBounds: Rect,
  viewportWorld: Rect,
  pasteCount: number,
  scale: number,
): { dx: number; dy: number } {
  const step = Math.max(1, Math.round(pasteCascadeScreenStep / Math.max(scale, 0.05)))

  if (rectsIntersect(sourceBounds, viewportWorld)) {
    const rawOffset = (pasteCount + 1) * step
    const nextX = wrapPositionInViewport(
      sourceBounds.x + rawOffset,
      sourceBounds.width,
      viewportWorld.x,
      viewportWorld.width,
    )
    const nextY = wrapPositionInViewport(
      sourceBounds.y + rawOffset,
      sourceBounds.height,
      viewportWorld.y,
      viewportWorld.height,
    )
    return {
      dx: nextX - sourceBounds.x,
      dy: nextY - sourceBounds.y,
    }
  }

  const centerDx =
    viewportWorld.x + viewportWorld.width / 2 - (sourceBounds.x + sourceBounds.width / 2)
  const centerDy =
    viewportWorld.y + viewportWorld.height / 2 - (sourceBounds.y + sourceBounds.height / 2)

  if (pasteCount === 0) {
    return { dx: centerDx, dy: centerDy }
  }

  const cascadeOffset = pasteCount * step
  const nextX = wrapPositionInViewport(
    sourceBounds.x + centerDx + cascadeOffset,
    sourceBounds.width,
    viewportWorld.x,
    viewportWorld.width,
  )
  const nextY = wrapPositionInViewport(
    sourceBounds.y + centerDy + cascadeOffset,
    sourceBounds.height,
    viewportWorld.y,
    viewportWorld.height,
  )
  return {
    dx: nextX - sourceBounds.x,
    dy: nextY - sourceBounds.y,
  }
}

export function instantiateClipboardPaste(
  snapshot: ClipboardSnapshot,
  existing: {
    placements: readonly Placement[]
    groups: readonly ImageGroup[]
    memos: readonly Memo[]
  },
  viewportWorld: Rect,
  pasteCount: number,
  scale: number,
  createId: () => string,
): PasteResult {
  const { dx, dy } = computePasteDelta(snapshot.sourceBounds, viewportWorld, pasteCount, scale)

  const maxExistingZIndex = Math.max(
    -1,
    ...existing.placements.map((placement) => placement.zIndex),
    ...existing.groups.map((group) => group.zIndex),
    ...existing.memos.map((memo) => memo.zIndex ?? -1),
  )

  let zCursor = maxExistingZIndex + 1
  let groupOrderCursor = nextGroupOrder(existing.groups)
  const groupIdMap = new Map<string, string>()

  const groups: ImageGroup[] = snapshot.groups.map((group) => {
    const id = createId()
    groupIdMap.set(group.id, id)
    const order = groupOrderCursor
    groupOrderCursor += 1
    const zIndex = zCursor
    zCursor += 1
    return {
      ...cloneGroup(group),
      id,
      order,
      zIndex,
    }
  })

  let registrationOrderCursor = nextRegistrationOrder(existing.placements)
  const placementIdMap = new Map<string, string>()
  const pastedPlacementMap = new Map<string, Placement>()

  const placements: Placement[] = snapshot.placements.map((placement) => {
    const id = createId()
    placementIdMap.set(placement.id, id)
    const registrationOrder = registrationOrderCursor
    registrationOrderCursor += 1
    const zIndex = zCursor
    zCursor += 1
    const remappedGroupId =
      placement.groupId !== undefined ? groupIdMap.get(placement.groupId) : undefined
    const nextPlacement: Placement = {
      ...clonePlacement(placement),
      id,
      x: placement.x + dx,
      y: placement.y + dy,
      registrationOrder,
      zIndex,
      ...(remappedGroupId !== undefined ? { groupId: remappedGroupId } : { groupId: undefined }),
    }
    if (remappedGroupId === undefined) {
      delete nextPlacement.groupId
    }
    pastedPlacementMap.set(id, nextPlacement)
    return nextPlacement
  })

  const memos: Memo[] = snapshot.memos.map((memo) => {
    const id = createId()
    const remappedPlacementId =
      memo.placementId !== undefined ? placementIdMap.get(memo.placementId) : undefined
    const hostPlacement =
      remappedPlacementId !== undefined ? pastedPlacementMap.get(remappedPlacementId) : undefined
    const zIndex = hostPlacement !== undefined ? hostPlacement.zIndex : zCursor
    if (hostPlacement === undefined) {
      zCursor += 1
    }
    const nextMemo: Memo = {
      ...cloneMemo(memo),
      id,
      zIndex,
      ...(memo.x !== undefined ? { x: memo.x + dx } : {}),
      ...(memo.y !== undefined ? { y: memo.y + dy } : {}),
    }
    if (remappedPlacementId !== undefined) {
      nextMemo.placementId = remappedPlacementId
    } else {
      delete nextMemo.placementId
    }
    return nextMemo
  })

  const pastedBounds: Rect = {
    x: snapshot.sourceBounds.x + dx,
    y: snapshot.sourceBounds.y + dy,
    width: snapshot.sourceBounds.width,
    height: snapshot.sourceBounds.height,
  }

  return {
    placements,
    groups,
    memos,
    pastedBounds,
  }
}
