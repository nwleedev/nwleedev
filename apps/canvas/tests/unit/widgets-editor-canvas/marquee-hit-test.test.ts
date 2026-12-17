import { describe, expect, test } from "vitest"

import {
  badgeGap,
  badgeHeight,
  groupContentBounds,
  groupOuterBadgeRect,
  groupOuterBounds,
  type ImageGroup,
  type Memo,
  type Placement,
  type ProjectDocument,
} from "@/entities/project"
import {
  hitTestMarquee,
  hitTestWorldPoint,
  mergeMarqueeSelection,
  normalizeMarqueeRect,
} from "@/widgets/editor-canvas"

function createDocument(overrides: {
  placements?: Placement[]
  groups?: ImageGroup[]
  memos?: Memo[]
}): ProjectDocument {
  return {
    project: {
      id: "project-1",
      title: "Test Project",
      updatedAt: 1,
      revision: 1,
    },
    assets: [],
    placements: overrides.placements ?? [],
    groups: overrides.groups ?? [],
    memos: overrides.memos ?? [],
    memoUpdates: [],
  }
}

function createPlacement(overrides: Partial<Placement> & { id: string }): Placement {
  return {
    projectId: "project-1",
    assetId: overrides.id,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    zIndex: 0,
    quality: 0.9,
    ...overrides,
  }
}

function createMemo(overrides: Partial<Memo> & { id: string }): Memo {
  return {
    projectId: "project-1",
    x: 0,
    y: 0,
    width: 120,
    height: 80,
    zIndex: 0,
    ...overrides,
  }
}

describe("normalizeMarqueeRect", () => {
  test("normalizes reverse-drag coordinates when start is greater than current on both axes", () => {
    const rect = normalizeMarqueeRect({ x: 320, y: 240 }, { x: 120, y: 90 })
    expect(rect).toEqual({ x: 120, y: 90, width: 200, height: 150 })
  })

  test("normalizes mixed-direction drags", () => {
    expect(normalizeMarqueeRect({ x: 300, y: 50 }, { x: 100, y: 200 })).toEqual({
      x: 100,
      y: 50,
      width: 200,
      height: 150,
    })
    expect(normalizeMarqueeRect({ x: 100, y: 200 }, { x: 300, y: 50 })).toEqual({
      x: 100,
      y: 50,
      width: 200,
      height: 150,
    })
  })
})

describe("hitTestMarquee", () => {
  test("includes elements with 1px boundary contact and excludes elements with a 1px gap", () => {
    const placement = createPlacement({
      id: "placement-1",
      x: 100,
      y: 100,
      width: 100,
      height: 100,
      zIndex: 0,
    })
    const memo = createMemo({
      id: "memo-1",
      x: 400,
      y: 100,
      width: 120,
      height: 80,
      zIndex: 1,
    })
    const document = createDocument({ placements: [placement], memos: [memo] })
    const badgeTop = placement.y - badgeGap - badgeHeight

    expect(hitTestMarquee(document, { x: 50, y: 120, width: 50, height: 40 })).toEqual([
      "placement-1",
    ])
    expect(hitTestMarquee(document, { x: 50, y: 120, width: 49, height: 40 })).toEqual([])

    expect(hitTestMarquee(document, { x: 200, y: 120, width: 40, height: 40 })).toEqual([
      "placement-1",
    ])
    expect(hitTestMarquee(document, { x: 201, y: 120, width: 40, height: 40 })).toEqual([])

    expect(hitTestMarquee(document, { x: 120, y: 200, width: 40, height: 30 })).toEqual([
      "placement-1",
    ])
    expect(hitTestMarquee(document, { x: 120, y: 201, width: 40, height: 30 })).toEqual([])

    expect(hitTestMarquee(document, { x: 100, y: badgeTop - 20, width: 20, height: 20 })).toEqual([
      "placement-1",
    ])
    expect(hitTestMarquee(document, { x: 100, y: badgeTop - 21, width: 20, height: 20 })).toEqual(
      [],
    )

    expect(hitTestMarquee(document, { x: 350, y: 100, width: 50, height: 20 })).toEqual(["memo-1"])
    expect(hitTestMarquee(document, { x: 350, y: 100, width: 49, height: 20 })).toEqual([])
    expect(hitTestMarquee(document, { x: 420, y: 80, width: 20, height: 20 })).toEqual(["memo-1"])
    expect(hitTestMarquee(document, { x: 420, y: 79, width: 20, height: 20 })).toEqual([])
  })

  test("selects intersecting groups, standalone images, and detached memos in scene order", () => {
    const group: ImageGroup = {
      id: "group-1",
      projectId: "project-1",
      order: 1,
      zIndex: 1,
    }
    const memberA = createPlacement({
      id: "member-a",
      groupId: "group-1",
      x: 50,
      y: 100,
      width: 80,
      height: 80,
      zIndex: 1,
    })
    const memberB = createPlacement({
      id: "member-b",
      groupId: "group-1",
      x: 150,
      y: 100,
      width: 80,
      height: 80,
      zIndex: 2,
    })
    const standalone = createPlacement({
      id: "standalone-1",
      x: 260,
      y: 120,
      width: 90,
      height: 90,
      zIndex: 3,
    })
    const detachedMemo = createMemo({
      id: "memo-1",
      x: 370,
      y: 140,
      width: 100,
      height: 70,
      zIndex: 4,
    })
    const outsideStandalone = createPlacement({
      id: "outside-1",
      x: 900,
      y: 900,
      width: 60,
      height: 60,
      zIndex: 5,
    })

    const document = createDocument({
      groups: [group],
      placements: [memberA, memberB, standalone, outsideStandalone],
      memos: [detachedMemo],
    })

    const marquee = normalizeMarqueeRect({ x: 420, y: 200 }, { x: 100, y: 90 })
    expect(hitTestMarquee(document, marquee)).toEqual(["group-1", "standalone-1", "memo-1"])
  })

  test("selects a 10px bordered group via its outer badge in hitTestWorldPoint and hitTestMarquee and misses outside the badge gap", () => {
    const border = { enabled: true, width: 10, color: "#111111" }
    const group: ImageGroup = {
      id: "group-bordered",
      projectId: "project-1",
      order: 1,
      border,
      zIndex: 1,
    }
    const member = createPlacement({
      id: "member-1",
      groupId: group.id,
      x: 200,
      y: 200,
      width: 120,
      height: 80,
      zIndex: 1,
    })
    const document = createDocument({
      groups: [group],
      placements: [member],
    })

    const contentBounds = groupContentBounds([member])
    expect(contentBounds).toBeDefined()
    if (!contentBounds) return

    const outerBounds = groupOuterBounds(contentBounds, border)
    const badgeRect = groupOuterBadgeRect(contentBounds, border, "그룹 1")
    const emptySelected = new Set<string>()

    expect(
      hitTestWorldPoint(
        document,
        { x: badgeRect.x + 8, y: badgeRect.y + 8 },
        emptySelected,
      ),
    ).toEqual({ kind: "group", id: group.id })

    expect(
      hitTestWorldPoint(
        document,
        { x: outerBounds.x + 4, y: outerBounds.y + 4 },
        emptySelected,
      ),
    ).toEqual({ kind: "group", id: group.id })

    expect(
      hitTestWorldPoint(
        document,
        { x: badgeRect.x + 8, y: outerBounds.y - (badgeGap / 2) },
        emptySelected,
      ),
    ).toBeUndefined()

    expect(
      hitTestWorldPoint(
        document,
        { x: badgeRect.x + 8, y: badgeRect.y - 2 },
        emptySelected,
      ),
    ).toBeUndefined()

    expect(
      hitTestWorldPoint(
        document,
        { x: badgeRect.x + badgeRect.width + 2, y: badgeRect.y + 8 },
        emptySelected,
      ),
    ).toBeUndefined()

    expect(
      hitTestMarquee(document, {
        x: badgeRect.x + 2,
        y: badgeRect.y + 2,
        width: 10,
        height: 10,
      }),
    ).toEqual([group.id])

    expect(
      hitTestMarquee(document, {
        x: badgeRect.x + 2,
        y: badgeRect.y - 11,
        width: 10,
        height: 10,
      }),
    ).toEqual([])

    expect(
      hitTestMarquee(document, {
        x: outerBounds.x - 11,
        y: outerBounds.y + 10,
        width: 10,
        height: 10,
      }),
    ).toEqual([])
  })
})

describe("mergeMarqueeSelection", () => {
  test("preserves initial baseIds when additive marquee shrinks back out of elements", () => {
    const baseIds = new Set(["standalone-1", "group-1"])

    const expanded = mergeMarqueeSelection(baseIds, ["group-1", "memo-1", "memo-2"], true)
    expect([...expanded]).toEqual(["standalone-1", "group-1", "memo-1", "memo-2"])

    const shrunk = mergeMarqueeSelection(baseIds, ["memo-1"], true)
    expect([...shrunk]).toEqual(["standalone-1", "group-1", "memo-1"])

    const emptyDrag = mergeMarqueeSelection(baseIds, [], true)
    expect([...emptyDrag]).toEqual(["standalone-1", "group-1"])
    expect([...baseIds]).toEqual(["standalone-1", "group-1"])
  })

  test("replaces selection when additive is false", () => {
    const baseIds = new Set(["standalone-1", "group-1"])
    const replaced = mergeMarqueeSelection(baseIds, ["memo-1"], false)
    expect([...replaced]).toEqual(["memo-1"])
  })
})
