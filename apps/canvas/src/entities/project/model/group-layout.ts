import { outsideBadgeRect } from "./border-geometry"
import type { Rect } from "./geometry"
import type { GroupLayoutDirection, Placement } from "./records"
import { resolvePlacementBadgeLabel } from "./registration-order"

export const groupLayoutGap = 16

function clonePlacement(placement: Placement): Placement {
  return {
    ...placement,
    ...(placement.crop !== undefined ? { crop: { ...placement.crop } } : {}),
    ...(placement.border !== undefined ? { border: { ...placement.border } } : {}),
  }
}

export function unionRects(rects: readonly Rect[]): Rect | undefined {
  if (rects.length === 0) return undefined
  let minX = rects[0].x
  let minY = rects[0].y
  let maxX = rects[0].x + rects[0].width
  let maxY = rects[0].y + rects[0].height
  for (let index = 1; index < rects.length; index += 1) {
    const rect = rects[index]
    minX = Math.min(minX, rect.x)
    minY = Math.min(minY, rect.y)
    maxX = Math.max(maxX, rect.x + rect.width)
    maxY = Math.max(maxY, rect.y + rect.height)
  }
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

export function groupImageBounds(members: readonly Placement[]): Rect | undefined {
  return unionRects(members)
}

export function groupContentBounds(members: readonly Placement[]): Rect | undefined {
  const rects: Rect[] = []
  for (const member of members) {
    rects.push(
      { x: member.x, y: member.y, width: member.width, height: member.height },
      outsideBadgeRect(member, resolvePlacementBadgeLabel(member)),
    )
  }
  return unionRects(rects)
}

function compareArrangedMembers(
  left: Placement,
  right: Placement,
  direction: GroupLayoutDirection,
): number {
  const primary = direction === "horizontal" ? left.x - right.x : left.y - right.y
  if (primary !== 0) return primary
  const secondary = direction === "horizontal" ? left.y - right.y : left.x - right.x
  if (secondary !== 0) return secondary
  const leftOrder = left.registrationOrder ?? left.zIndex
  const rightOrder = right.registrationOrder ?? right.zIndex
  return leftOrder - rightOrder
}

export function arrangeGroup(
  members: readonly Placement[],
  direction: GroupLayoutDirection,
  gap = groupLayoutGap,
): Placement[] {
  if (members.length <= 1) {
    return members.map(clonePlacement)
  }
  const origin = groupImageBounds(members)
  if (origin === undefined) {
    return []
  }
  const sorted = [...members].sort((left, right) => compareArrangedMembers(left, right, direction))
  let cursor = direction === "horizontal" ? origin.x : origin.y
  return sorted.map((member) => {
    const nextX = direction === "horizontal" ? cursor : origin.x
    const nextY = direction === "horizontal" ? origin.y : cursor
    cursor += (direction === "horizontal" ? member.width : member.height) + gap
    return {
      ...clonePlacement(member),
      x: nextX,
      y: nextY,
    }
  })
}
