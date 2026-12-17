import assert from "node:assert/strict"
import { test } from "vitest"

import {
  attachMemo,
  badgeFontSize,
  badgeGap,
  badgeHeight,
  badgeMaxWidth,
  badgeMinimumWidth,
  badgePaddingX,
  borderInsetRect,
  borderOuterBounds,
  borderOutsetRect,
  buildSceneOrder,
  createDetachedMemo,
  defaultBorderStyle,
  effectiveWorldStroke,
  estimateBadgeWidth,
  groupOuterBadgeRect,
  groupOuterBounds,
  nextGroupOrder,
  nextRegistrationOrder,
  nextSceneZIndex,
  normalizeLabel,
  outsideBadgeRect,
  renumberPlacements,
  resolveBorderStyle,
  resolveGroupBadgeLabel,
  resolvePlacementBadgeLabel,
  syncGroupMemberZOrder,
  truncateBadgeLabel,
  type ImageGroup,
  type Placement,
} from "@/entities/project"

function makePlacement(overrides: Partial<Placement> & Pick<Placement, "id" | "zIndex">): Placement {
  return {
    projectId: "project-1",
    assetId: overrides.id,
    x: 0,
    y: 0,
    width: 100,
    height: 80,
    quality: 100,
    ...overrides,
  }
}

function makeGroup(overrides: Partial<ImageGroup> & Pick<ImageGroup, "id" | "order" | "zIndex">): ImageGroup {
  return {
    projectId: "project-1",
    ...overrides,
  }
}

test("deleting a middle placement and renumbering updates registrationOrder sequentially without mutating zIndex", () => {
  const first = makePlacement({ id: "p-1", zIndex: 4, registrationOrder: 1 })
  const middle = makePlacement({ id: "p-2", zIndex: 1, registrationOrder: 2 })
  const last = makePlacement({ id: "p-3", zIndex: 9, registrationOrder: 3 })
  const remaining = [last, first]

  const renumbered = renumberPlacements(remaining)

  assert.deepEqual(
    renumbered.map(({ id, registrationOrder, zIndex }) => ({ id, registrationOrder, zIndex })),
    [
      { id: "p-3", registrationOrder: 2, zIndex: 9 },
      { id: "p-1", registrationOrder: 1, zIndex: 4 },
    ],
  )
  assert.equal(last.registrationOrder, 3)
  assert.equal(middle.zIndex, 1)
  assert.equal(nextRegistrationOrder(renumbered), 3)
  assert.equal(nextRegistrationOrder([]), 1)
})

test("badge label resolvers prefer trimmed custom labels and revert to default numbering when blank", () => {
  assert.equal(normalizeLabel("   "), undefined)
  assert.equal(normalizeLabel("  Hero  "), "Hero")

  assert.equal(
    resolvePlacementBadgeLabel(makePlacement({ id: "p-1", zIndex: 2, registrationOrder: 5, label: "  Banner  " })),
    "Banner",
  )
  assert.equal(
    resolvePlacementBadgeLabel(makePlacement({ id: "p-2", zIndex: 2, registrationOrder: 5, label: "   " })),
    "5",
  )
  assert.equal(
    resolvePlacementBadgeLabel(makePlacement({ id: "p-3", zIndex: 2 }), 4),
    "4",
  )
  assert.equal(
    resolvePlacementBadgeLabel(makePlacement({ id: "p-4", zIndex: 2 })),
    "3",
  )

  const group = makeGroup({ id: "g-1", order: 3, zIndex: 0 })
  assert.equal(resolveGroupBadgeLabel(group), "그룹 3")
  assert.equal(resolveGroupBadgeLabel({ ...group, label: "   " }), "그룹 3")
  assert.equal(resolveGroupBadgeLabel({ ...group, label: "  카드 묶음  " }), "카드 묶음")
  assert.equal(nextGroupOrder([group]), 4)
  assert.equal(nextGroupOrder([]), 1)
})

test("borderInsetRect shifts inward by half stroke and switches to filled mode for thin frames", () => {
  assert.deepEqual(borderInsetRect({ x: 10, y: 20, width: 100, height: 60 }, 4), {
    rect: { x: 12, y: 22, width: 96, height: 56 },
    strokeWidth: 4,
    filled: false,
  })
  assert.deepEqual(borderInsetRect({ x: 10, y: 20, width: 8, height: 60 }, 4), {
    rect: { x: 10, y: 20, width: 8, height: 60 },
    strokeWidth: 0,
    filled: true,
  })
  assert.deepEqual(borderInsetRect({ x: 10, y: 20, width: 60, height: 6 }, 4), {
    rect: { x: 10, y: 20, width: 60, height: 6 },
    strokeWidth: 0,
    filled: true,
  })
  assert.deepEqual(borderInsetRect({ x: 10, y: 20, width: 60, height: 40 }, 0), {
    rect: { x: 10, y: 20, width: 60, height: 40 },
    strokeWidth: 0,
    filled: false,
  })
})

test("borderOutsetRect and borderOuterBounds expand outside anchor and effectiveWorldStroke maintains at least one device pixel", () => {
  const frame = { x: 100, y: 200, width: 80, height: 40 }
  assert.deepEqual(borderOutsetRect(frame, 6), { x: 97, y: 197, width: 86, height: 46 })
  assert.deepEqual(borderOuterBounds(frame, 6), { x: 94, y: 194, width: 92, height: 52 })

  assert.equal(effectiveWorldStroke(2, 1, 1), 2)
  assert.equal(effectiveWorldStroke(2, 2, 2), 2)
  assert.equal(effectiveWorldStroke(1, 0.25, 1), 4)
  assert.equal(effectiveWorldStroke(1, 0.25, 2), 2)

  assert.deepEqual(resolveBorderStyle(undefined), defaultBorderStyle)
  const custom = { enabled: false, width: 5, color: "#123456" }
  assert.deepEqual(resolveBorderStyle(custom), custom)
})

test("unified badge dimension tokens match the specified world-pixel typography and sizing", () => {
  assert.equal(badgeHeight, 26)
  assert.equal(badgeFontSize, 14)
  assert.equal(badgePaddingX, 10)
  assert.equal(badgeMinimumWidth, 28)
  assert.equal(badgeMaxWidth, 300)
  assert.equal(badgeGap, 8)
})

test("outsideBadgeRect places badge strictly above anchor with expected gap and width invariants", () => {
  const anchor = { x: 40, y: 120, width: 160, height: 90 }
  const label = "그룹 1"
  const badge = outsideBadgeRect(anchor, label)

  assert.equal(badge.x, anchor.x)
  assert.equal(badge.height, badgeHeight)
  assert.equal(badge.y + badge.height, anchor.y - badgeGap)
  assert.ok(badge.y + badge.height < anchor.y)
  assert.equal(badge.width, estimateBadgeWidth(label))

  assert.ok(estimateBadgeWidth("그룹 1") > estimateBadgeWidth("abcd"))
  assert.equal(estimateBadgeWidth(""), badgeMinimumWidth)
  assert.deepEqual(outsideBadgeRect(anchor, label, 88), {
    x: anchor.x,
    y: anchor.y - badgeGap - badgeHeight,
    width: 88,
    height: badgeHeight,
  })

  const longLabel = "아주 긴 이미지 및 그룹 라벨 텍스트가 최대 너비 상한을 초과하는 경우"
  const cappedByEstimate = outsideBadgeRect(anchor, longLabel)
  assert.ok(estimateBadgeWidth(longLabel) > badgeMaxWidth)
  assert.equal(cappedByEstimate.width, badgeMaxWidth)

  const cappedByMeasurement = outsideBadgeRect(anchor, label, badgeMaxWidth + 120)
  assert.equal(cappedByMeasurement.width, badgeMaxWidth)
})

test("groupOuterBounds and groupOuterBadgeRect clear enabled 1px and 10px borders by badgeGap and use contentBounds when disabled", () => {
  const contentBounds = { x: 100, y: 200, width: 180, height: 120 }
  const label = "그룹 1"

  for (const width of [1, 10]) {
    const border = { enabled: true, width, color: "#111111" }
    const outer = groupOuterBounds(contentBounds, border)
    const badge = groupOuterBadgeRect(contentBounds, border, label)
    const badgeBottom = badge.y + badge.height

    assert.deepEqual(outer, borderOuterBounds(contentBounds, width))
    assert.equal(badge.x, outer.x)
    assert.equal(badgeBottom, outer.y - badgeGap)
    assert.ok(badgeBottom < outer.y)
  }

  const disabledBorder = { enabled: false, width: 10, color: "#111111" }
  const disabledOuter = groupOuterBounds(contentBounds, disabledBorder)
  const disabledBadge = groupOuterBadgeRect(contentBounds, disabledBorder, label)

  assert.deepEqual(disabledOuter, contentBounds)
  assert.equal(disabledBadge.x, contentBounds.x)
  assert.equal(disabledBadge.y + disabledBadge.height, contentBounds.y - badgeGap)
})

test("truncateBadgeLabel preserves fitting labels, adds ellipsis when overflowing, and respects custom measureText", () => {
  const measureFixedWidth = (text: string) => Array.from(text).length * 10

  assert.equal(truncateBadgeLabel("짧은 라벨", 200), "짧은 라벨")
  assert.equal(truncateBadgeLabel("ABCD", 40, measureFixedWidth), "ABCD")

  const truncatedCustom = truncateBadgeLabel("ABCDEFGH", 45, measureFixedWidth)
  assert.equal(truncatedCustom, "ABC\u2026")
  assert.ok(measureFixedWidth(truncatedCustom) <= 45)

  const truncatedDefault = truncateBadgeLabel("매우 긴 한국어 라벨 텍스트입니다", 80)
  assert.equal(truncatedDefault.endsWith("\u2026"), true)
  assert.ok(truncatedDefault.length < "매우 긴 한국어 라벨 텍스트입니다".length)

  assert.equal(truncateBadgeLabel("", 50, measureFixedWidth), "")
  assert.equal(truncateBadgeLabel("ABCD", 0, measureFixedWidth), "")
  assert.equal(truncateBadgeLabel("ABCD", 5, measureFixedWidth), "")
})

test("buildSceneOrder and syncGroupMemberZOrder keep grouped placements synchronized with group zIndex", () => {
  const group = makeGroup({ id: "g-1", order: 1, zIndex: 2 })
  const memberA = makePlacement({ id: "p-a", groupId: "g-1", zIndex: 1 })
  const memberB = makePlacement({ id: "p-b", groupId: "g-1", zIndex: 0 })
  const externalBefore = makePlacement({ id: "p-before", zIndex: 1 })
  const externalSameZ = makePlacement({ id: "p-same", zIndex: 2 })
  const externalAfter = makePlacement({ id: "p-after", zIndex: 3 })
  const attached = attachMemo("m-attached", externalBefore)
  const detachedSameZ = createDetachedMemo("m-detached-same", "project-1", { x: 10, y: 20 }, 2)
  const detachedLast = createDetachedMemo("m-detached-last", "project-1", { x: 30, y: 40 }, 5)

  const preSyncOrder = buildSceneOrder(
    [memberA, memberB, externalBefore, externalSameZ, externalAfter],
    [group],
    [attached, detachedSameZ, detachedLast],
  )

  const groupEntries = preSyncOrder.filter((entry) => entry.kind === "group")
  assert.equal(groupEntries.length, 1)
  assert.equal(groupEntries[0].id, "g-1")
  assert.equal(groupEntries[0].zIndex, group.zIndex)
  assert.deepEqual(groupEntries[0].memberIds, ["p-b", "p-a"])

  const topLevelPlacementIds = preSyncOrder
    .filter((entry) => entry.kind === "placement")
    .map((entry) => entry.id)
  assert.equal(topLevelPlacementIds.includes("p-a"), false)
  assert.equal(topLevelPlacementIds.includes("p-b"), false)

  const beforeIndex = preSyncOrder.findIndex((entry) => entry.kind === "placement" && entry.id === "p-before")
  const preGroupIndex = preSyncOrder.findIndex((entry) => entry.kind === "group" && entry.id === "g-1")
  const afterIndex = preSyncOrder.findIndex((entry) => entry.kind === "placement" && entry.id === "p-after")
  assert.ok(beforeIndex >= 0 && preGroupIndex > beforeIndex)
  assert.ok(afterIndex > preGroupIndex)

  const topLevelMemoIds = preSyncOrder
    .filter((entry) => entry.kind === "memo")
    .map((entry) => entry.id)
  assert.equal(topLevelMemoIds.includes("m-attached"), false)
  assert.equal(topLevelMemoIds.includes("m-detached-same"), true)
  assert.equal(topLevelMemoIds.includes("m-detached-last"), true)

  const syncedPlacements = syncGroupMemberZOrder(
    [memberA, memberB, externalBefore, externalSameZ, externalAfter],
    [group],
  )
  for (const placement of syncedPlacements) {
    if (placement.groupId === group.id) {
      assert.equal(placement.zIndex, group.zIndex)
    }
  }
  assert.equal(syncedPlacements.find(({ id }) => id === "p-before")?.zIndex, 1)
  assert.equal(syncedPlacements.find(({ id }) => id === "p-same")?.zIndex, 2)
  assert.equal(syncedPlacements.find(({ id }) => id === "p-after")?.zIndex, 3)

  const postSyncOrder = buildSceneOrder(syncedPlacements, [group], [detachedLast])
  const postBeforeIndex = postSyncOrder.findIndex((entry) => entry.kind === "placement" && entry.id === "p-before")
  const postGroupIndex = postSyncOrder.findIndex((entry) => entry.kind === "group" && entry.id === "g-1")
  const postAfterIndex = postSyncOrder.findIndex((entry) => entry.kind === "placement" && entry.id === "p-after")
  assert.ok(postBeforeIndex >= 0 && postGroupIndex > postBeforeIndex)
  assert.ok(postAfterIndex > postGroupIndex)

  assert.equal(nextSceneZIndex(syncedPlacements, [group], [detachedLast]), 6)
  assert.equal(nextSceneZIndex([], [], []), 0)
})
