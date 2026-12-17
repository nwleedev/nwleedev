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
  if ((imageBounds === undefined) || (contentBounds === undefined)) {
    return undefined
  }
  return {
    imageBounds,
    contentBounds,
    members: members.map(cloneMember),
  }
}

const cornerHandles = new Set<GroupResizeHandle>([
  "top-left",
  "top-right",
  "bottom-right",
  "bottom-left",
])
const leftEdgeHandles = new Set<GroupResizeHandle>(["left", "top-left", "bottom-left"])
const topEdgeHandles = new Set<GroupResizeHandle>(["top", "top-left", "top-right"])
const horizontalEdgeHandles = new Set<GroupResizeHandle>(["left", "right"])

type ResizeTransform = {
  anchorX: number
  anchorY: number
  rawScale: number
}

function computeMinimumScale(members: readonly Placement[]): number {
  let minScaleX = 0
  let minScaleY = 0
  for (const member of members) {
    minScaleX = Math.max(minScaleX, minimumMemberFrameSize / member.width)
    minScaleY = Math.max(minScaleY, minimumMemberFrameSize / member.height)
  }
  return Math.max(minScaleX, minScaleY)
}

function resolveCornerTransform(
  bounds: Rect,
  handle: GroupResizeHandle,
  delta: { x: number; y: number },
): ResizeTransform {
  const left = leftEdgeHandles.has(handle)
  const top = topEdgeHandles.has(handle)
  const anchorX = left ? bounds.x + bounds.width : bounds.x
  const anchorY = top ? bounds.y + bounds.height : bounds.y
  const targetWidth = left ? bounds.width - delta.x : bounds.width + delta.x
  const targetHeight = top ? bounds.height - delta.y : bounds.height + delta.y
  const widthSquared = bounds.width ** 2
  const heightSquared = bounds.height ** 2
  const numerator = (targetWidth * bounds.width) + (targetHeight * bounds.height)
  const rawScale = numerator / (widthSquared + heightSquared)
  return { anchorX, anchorY, rawScale }
}

function resolveEdgeTransform(
  bounds: Rect,
  handle: GroupResizeHandle,
  delta: { x: number; y: number },
): ResizeTransform {
  if (horizontalEdgeHandles.has(handle)) {
    const left = handle === "left"
    const anchorX = left ? bounds.x + bounds.width : bounds.x
    const anchorY = bounds.y + (bounds.height / 2)
    const targetWidth = left ? bounds.width - delta.x : bounds.width + delta.x
    const rawScale = targetWidth / bounds.width
    return { anchorX, anchorY, rawScale }
  }
  const top = handle === "top"
  const anchorX = bounds.x + (bounds.width / 2)
  const anchorY = top ? bounds.y + bounds.height : bounds.y
  const targetHeight = top ? bounds.height - delta.y : bounds.height + delta.y
  const rawScale = targetHeight / bounds.height
  return { anchorX, anchorY, rawScale }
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
  const minScale = computeMinimumScale(snapshot.members)
  const { anchorX, anchorY, rawScale } = cornerHandles.has(handle)
    ? resolveCornerTransform(bounds, handle, delta)
    : resolveEdgeTransform(bounds, handle, delta)
  const uniformScale = Math.max(minScale, rawScale)

  return snapshot.members.map((member) => ({
    ...cloneMember(member),
    x: anchorX + ((member.x - anchorX) * uniformScale),
    y: anchorY + ((member.y - anchorY) * uniformScale),
    width: member.width * uniformScale,
    height: member.height * uniformScale,
  }))
}
