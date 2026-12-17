import type { Rect } from "./geometry"
import { groupContentBounds, groupImageBounds } from "./group-layout"
import type { Placement } from "./records"

export const minimumMemberFrameSize = 1

export type GroupResizeHandle =
  | "top-left"
  | "top"
  | "top-right"
  | "right"
  | "bottom-right"
  | "bottom"
  | "bottom-left"
  | "left"

export type GroupResizeSnapshot = {
  imageBounds: Rect
  contentBounds: Rect
  members: readonly Placement[]
}

function cloneMember(member: Placement): Placement {
  return {
    ...member,
    ...(member.crop !== undefined ? { crop: { ...member.crop } } : {}),
    ...(member.border !== undefined ? { border: { ...member.border } } : {}),
  }
}

export function createGroupResizeSnapshot(
  members: readonly Placement[],
): GroupResizeSnapshot | undefined {
  const imageBounds = groupImageBounds(members)
  const contentBounds = groupContentBounds(members)
  if (imageBounds === undefined || contentBounds === undefined) {
    return undefined
  }
  return {
    imageBounds,
    contentBounds,
    members: members.map(cloneMember),
  }
}

function isCornerHandle(handle: GroupResizeHandle): boolean {
  return (
    handle === "top-left" ||
    handle === "top-right" ||
    handle === "bottom-right" ||
    handle === "bottom-left"
  )
}

function hasLeftEdge(handle: GroupResizeHandle): boolean {
  return handle === "left" || handle === "top-left" || handle === "bottom-left"
}

function hasRightEdge(handle: GroupResizeHandle): boolean {
  return handle === "right" || handle === "top-right" || handle === "bottom-right"
}

function hasTopEdge(handle: GroupResizeHandle): boolean {
  return handle === "top" || handle === "top-left" || handle === "top-right"
}

function hasBottomEdge(handle: GroupResizeHandle): boolean {
  return handle === "bottom" || handle === "bottom-left" || handle === "bottom-right"
}

export function resizeGroupMembers(
  snapshot: GroupResizeSnapshot,
  handle: GroupResizeHandle,
  delta: { x: number; y: number },
): Placement[] {
  if (snapshot.members.length === 0) {
    return []
  }

  const bounds = snapshot.imageBounds
  const left = hasLeftEdge(handle)
  const right = hasRightEdge(handle)
  const top = hasTopEdge(handle)
  const bottom = hasBottomEdge(handle)

  const anchorX = left ? bounds.x + bounds.width : bounds.x
  const anchorY = top ? bounds.y + bounds.height : bounds.y

  const rawScaleX = left
    ? (bounds.width - delta.x) / bounds.width
    : right
      ? (bounds.width + delta.x) / bounds.width
      : 1
  const rawScaleY = top
    ? (bounds.height - delta.y) / bounds.height
    : bottom
      ? (bounds.height + delta.y) / bounds.height
      : 1

  const minScaleX = Math.max(
    ...snapshot.members.map((member) => minimumMemberFrameSize / member.width),
  )
  const minScaleY = Math.max(
    ...snapshot.members.map((member) => minimumMemberFrameSize / member.height),
  )

  let scaleX: number
  let scaleY: number

  if (isCornerHandle(handle)) {
    const primaryScale = Math.abs(rawScaleX - 1) >= Math.abs(rawScaleY - 1) ? rawScaleX : rawScaleY
    const minScale = Math.max(minScaleX, minScaleY)
    const uniformScale = Math.max(minScale, primaryScale)
    scaleX = uniformScale
    scaleY = uniformScale
  } else {
    scaleX = left || right ? Math.max(minScaleX, rawScaleX) : 1
    scaleY = top || bottom ? Math.max(minScaleY, rawScaleY) : 1
  }

  return snapshot.members.map((member) => ({
    ...cloneMember(member),
    x: anchorX + (member.x - anchorX) * scaleX,
    y: anchorY + (member.y - anchorY) * scaleY,
    width: member.width * scaleX,
    height: member.height * scaleY,
  }))
}
