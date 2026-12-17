import {
  defaultOpacity,
  normalizeLabel,
  resolveBorderStyle,
  type ProjectDocument,
  type Rect,
} from "@/entities/project"

import { mapPlacedAssets } from "./placed-assets"

export const defaultPreviewZoom = 100

export type ExportSelectionState = {
  contentKey: string
  applied?: Rect
  draft?: Rect
}

export type ExportSelectionAction =
  | { type: "open" }
  | { type: "cancel" }
  | { type: "reset" }
  | { type: "change"; region: Rect }
  | { type: "apply"; bounds: Rect }

export function exportContentKey(document: ProjectDocument): string {
  const placements = mapPlacedAssets(document, (placement, asset) => {
    const border = resolveBorderStyle(placement.border)
    return [
      placement.id,
      asset.id,
      asset.mimeType,
      asset.originalWidth,
      asset.originalHeight,
      asset.original.size,
      asset.original.type,
      placement.registrationOrder ?? null,
      normalizeLabel(placement.label ?? "") ?? null,
      [border.enabled, border.width, border.color.toUpperCase()],
      placement.groupId ?? null,
      placement.zIndex,
      placement.x,
      placement.y,
      placement.width,
      placement.height,
      Boolean(placement.keepRatio),
      placement.crop ? [placement.crop.x, placement.crop.y, placement.crop.width, placement.crop.height] : null,
      placement.quality / 100,
      placement.opacity ?? defaultOpacity,
    ]
  })
  const groups = (document.groups ?? []).map((group, index) => {
    const border = resolveBorderStyle(group.border)
    return [
      group.id,
      index + 1,
      group.zIndex,
      group.order,
      normalizeLabel(group.label ?? "") ?? null,
      [border.enabled, border.width, border.color.toUpperCase()],
    ]
  })

  return JSON.stringify([placements, groups])
}

export function selectionForContent(state: ExportSelectionState | undefined, contentKey: string): ExportSelectionState {
  if (state?.contentKey === contentKey) return state
  return { contentKey }
}

export function sameRect(left: Rect, right: Rect) {
  return left.x === right.x && left.y === right.y && left.width === right.width && left.height === right.height
}

export function updateExportSelection(
  state: ExportSelectionState | undefined,
  contentKey: string,
  action: ExportSelectionAction,
): ExportSelectionState {
  const current = selectionForContent(state, contentKey)

  if (action.type === "reset") return { contentKey }
  if (action.type === "open") {
    return current.applied ? { contentKey, applied: current.applied, draft: current.applied } : { contentKey }
  }
  if (action.type === "cancel") {
    return current.applied ? { contentKey, applied: current.applied } : { contentKey }
  }
  if (action.type === "change") {
    if (current.applied) return { contentKey, applied: current.applied, draft: action.region }
    return { contentKey, draft: action.region }
  }

  const region = current.draft ?? current.applied
  if (!region || sameRect(region, action.bounds)) return { contentKey }
  return { contentKey, applied: region }
}
