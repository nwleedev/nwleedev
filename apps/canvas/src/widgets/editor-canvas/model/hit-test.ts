import {
  borderOuterBounds,
  buildSceneOrder,
  groupContentBounds,
  outsideBadgeRect,
  resolveBorderStyle,
  resolveGroupBadgeLabel,
  resolvePlacementBadgeLabel,
  unionRects,
  type ImageGroup,
  type Memo,
  type Placement,
  type ProjectDocument,
  type Rect,
} from "@/entities/project"

import type { SelectionTargetKind } from "./selection"
import type { Point } from "./viewport"

export type HitHandleKind = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w"

export type HitTarget =
  | { kind: "handle"; targetKind: SelectionTargetKind; id: string; handle: HitHandleKind }
  | { kind: "placement"; id: string; groupId?: string }
  | { kind: "group"; id: string }
  | { kind: "memo"; id: string }

function rectsIntersectInclusive(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  )
}

function pointInRect(point: Point, rect: Rect): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  )
}

function placementFrameRect(placement: Placement): Rect {
  return {
    x: placement.x,
    y: placement.y,
    width: placement.width,
    height: placement.height,
  }
}

function placementBadgeRect(placement: Placement): Rect {
  return outsideBadgeRect(placement, resolvePlacementBadgeLabel(placement))
}

function placementWithBadgeBounds(placement: Placement): Rect {
  const frame = placementFrameRect(placement)
  return unionRects([frame, placementBadgeRect(placement)]) ?? frame
}

function resolveGroupBorderedBounds(group: ImageGroup, contentBounds: Rect): Rect {
  const border = resolveBorderStyle(group.border)
  if (!border.enabled || border.width <= 0) return contentBounds
  return borderOuterBounds(contentBounds, border.width)
}

function detachedMemoRect(memo: Memo): Rect | undefined {
  if (memo.placementId !== undefined || memo.x === undefined || memo.y === undefined) {
    return undefined
  }
  return {
    x: memo.x,
    y: memo.y,
    width: memo.width,
    height: memo.height,
  }
}

export function normalizeMarqueeRect(start: Point, current: Point): Rect {
  return {
    x: Math.min(start.x, current.x),
    y: Math.min(start.y, current.y),
    width: Math.abs(current.x - start.x),
    height: Math.abs(current.y - start.y),
  }
}

export function hitTestMarquee(document: ProjectDocument, marqueeWorld: Rect): string[] {
  const groups = document.groups ?? []
  const placementById = new Map(document.placements.map((placement) => [placement.id, placement]))
  const groupById = new Map(groups.map((group) => [group.id, group]))
  const memoById = new Map(document.memos.map((memo) => [memo.id, memo]))
  const order = buildSceneOrder(document.placements, groups, document.memos)
  const matched: string[] = []

  for (const entry of order) {
    if (entry.kind === "placement") {
      const placement = placementById.get(entry.id)
      if (!placement) continue
      if (rectsIntersectInclusive(marqueeWorld, placementWithBadgeBounds(placement))) {
        matched.push(entry.id)
      }
      continue
    }

    if (entry.kind === "group") {
      const group = groupById.get(entry.id)
      if (!group) continue
      const members: Placement[] = []
      for (const memberId of entry.memberIds) {
        const member = placementById.get(memberId)
        if (member) members.push(member)
      }
      const contentBounds = groupContentBounds(members)
      if (!contentBounds) continue
      const badgeRect = outsideBadgeRect(contentBounds, resolveGroupBadgeLabel(group))
      const bounds = unionRects([contentBounds, badgeRect]) ?? contentBounds
      if (rectsIntersectInclusive(marqueeWorld, bounds)) {
        matched.push(entry.id)
      }
      continue
    }

    const memo = memoById.get(entry.id)
    if (!memo) continue
    const memoRect = detachedMemoRect(memo)
    if (memoRect && rectsIntersectInclusive(marqueeWorld, memoRect)) {
      matched.push(entry.id)
    }
  }

  return matched
}

export function mergeMarqueeSelection(
  baseIds: ReadonlySet<string>,
  hitIds: readonly string[],
  additive: boolean,
): ReadonlySet<string> {
  if (!additive) {
    return new Set(hitIds)
  }
  const merged = new Set(baseIds)
  for (const id of hitIds) {
    merged.add(id)
  }
  return merged
}

export function hitTestWorldPoint(
  document: ProjectDocument,
  worldPoint: Point,
  selectedIds: ReadonlySet<string>,
): HitTarget | undefined {
  const groups = document.groups ?? []
  const placementById = new Map(document.placements.map((placement) => [placement.id, placement]))
  const groupById = new Map(groups.map((group) => [group.id, group]))
  const memoById = new Map(document.memos.map((memo) => [memo.id, memo]))
  const order = buildSceneOrder(document.placements, groups, document.memos)

  for (let index = order.length - 1; index >= 0; index -= 1) {
    const entry = order[index]

    if (entry.kind === "group") {
      const group = groupById.get(entry.id)
      if (!group) continue
      const members: Placement[] = []
      for (const memberId of entry.memberIds) {
        const member = placementById.get(memberId)
        if (member) members.push(member)
      }
      const contentBounds = groupContentBounds(members)
      if (!contentBounds) continue

      const groupSelected =
        selectedIds.has(group.id) || entry.memberIds.some((memberId) => selectedIds.has(memberId))
      if (groupSelected) {
        for (let memberIndex = members.length - 1; memberIndex >= 0; memberIndex -= 1) {
          const member = members[memberIndex]
          if (
            pointInRect(worldPoint, placementFrameRect(member)) ||
            pointInRect(worldPoint, placementBadgeRect(member))
          ) {
            return { kind: "placement", id: member.id, groupId: group.id }
          }
        }
      }

      const borderedBounds = resolveGroupBorderedBounds(group, contentBounds)
      const groupBadge = outsideBadgeRect(borderedBounds, resolveGroupBadgeLabel(group))
      if (pointInRect(worldPoint, borderedBounds) || pointInRect(worldPoint, groupBadge)) {
        return { kind: "group", id: group.id }
      }
      continue
    }

    if (entry.kind === "placement") {
      const placement = placementById.get(entry.id)
      if (!placement) continue
      if (
        pointInRect(worldPoint, placementFrameRect(placement)) ||
        pointInRect(worldPoint, placementBadgeRect(placement))
      ) {
        return { kind: "placement", id: placement.id }
      }
      continue
    }

    const memo = memoById.get(entry.id)
    if (!memo) continue
    const memoRect = detachedMemoRect(memo)
    if (memoRect && pointInRect(worldPoint, memoRect)) {
      return { kind: "memo", id: memo.id }
    }
  }

  return undefined
}

export function computeSceneContentBounds(document: ProjectDocument): Rect | undefined {
  const rects: Rect[] = []
  const membersByGroup = new Map<string, Placement[]>()

  for (const placement of document.placements) {
    rects.push(placementFrameRect(placement), placementBadgeRect(placement))
    if (placement.groupId !== undefined) {
      const members = membersByGroup.get(placement.groupId)
      if (members) {
        members.push(placement)
      } else {
        membersByGroup.set(placement.groupId, [placement])
      }
    }
  }

  for (const group of document.groups ?? []) {
    const members = membersByGroup.get(group.id)
    if (!members || members.length === 0) continue
    const contentBounds = groupContentBounds(members)
    if (!contentBounds) continue
    const borderedBounds = resolveGroupBorderedBounds(group, contentBounds)
    rects.push(borderedBounds, outsideBadgeRect(borderedBounds, resolveGroupBadgeLabel(group)))
  }

  for (const memo of document.memos) {
    const memoRect = detachedMemoRect(memo)
    if (memoRect) {
      rects.push(memoRect)
    }
  }

  return unionRects(rects)
}
