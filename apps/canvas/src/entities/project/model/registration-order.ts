import type { ImageGroup, Placement } from "./records"

function compareIds(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

export function nextRegistrationOrder(placements: readonly Placement[]): number {
  return placements.reduce(
    (max, placement) => Math.max(max, placement.registrationOrder ?? placement.zIndex + 1),
    0,
  ) + 1
}

export function renumberPlacements(placements: readonly Placement[]): Placement[] {
  const sorted = [...placements].sort((left, right) => {
    const orderDifference = (left.registrationOrder ?? left.zIndex + 1) - (right.registrationOrder ?? right.zIndex + 1)
    if (orderDifference !== 0) return orderDifference
    const zIndexDifference = left.zIndex - right.zIndex
    if (zIndexDifference !== 0) return zIndexDifference
    return compareIds(left.id, right.id)
  })
  const orderById = new Map<string, number>()
  sorted.forEach((placement, index) => {
    orderById.set(placement.id, index + 1)
  })
  return placements.map((placement) => ({
    ...placement,
    registrationOrder: orderById.get(placement.id) ?? 1,
  }))
}

export function normalizeLabel(raw: string): string | undefined {
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function resolvePlacementBadgeLabel(
  placement: Pick<Placement, "label" | "registrationOrder" | "zIndex">,
  fallbackOrder?: number,
): string {
  return (
    normalizeLabel(placement.label ?? "") ??
    String(placement.registrationOrder ?? fallbackOrder ?? placement.zIndex + 1)
  )
}

export function resolveGroupBadgeLabel(group: Pick<ImageGroup, "label" | "order">): string {
  return normalizeLabel(group.label ?? "") ?? `그룹 ${group.order}`
}

export function nextGroupOrder(groups: readonly ImageGroup[]): number {
  return groups.reduce((max, group) => Math.max(max, group.order), 0) + 1
}
