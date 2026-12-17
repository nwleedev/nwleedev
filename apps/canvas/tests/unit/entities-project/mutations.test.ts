import { describe, expect, it } from "vitest"

import {
  applyDocumentMutation,
  applyTransientDrafts,
  createDetachedMemo,
  defaultBorderStyle,
  defaultMemoBackgroundColor,
  defaultOpacity,
  groupLayoutGap,
  maximumQuality,
  type Asset,
  type ImageGroup,
  type Memo,
  type Placement,
  type ProjectDocument,
  type TransientDraft,
} from "@/entities/project"

function createAsset(id: string, width = 400, height = 200): Asset {
  return {
    id,
    projectId: "project-1",
    mimeType: "image/png",
    originalWidth: width,
    originalHeight: height,
    original: new Blob(),
  }
}

function createPlacement(overrides: Partial<Placement> & Pick<Placement, "id">): Placement {
  return {
    projectId: "project-1",
    assetId: "asset-1",
    registrationOrder: 1,
    border: { ...defaultBorderStyle },
    x: 20,
    y: 30,
    width: 200,
    height: 100,
    zIndex: 0,
    quality: maximumQuality,
    opacity: defaultOpacity,
    ...overrides,
  }
}

function createGroup(overrides: Partial<ImageGroup> & Pick<ImageGroup, "id">): ImageGroup {
  return {
    projectId: "project-1",
    order: 1,
    border: { ...defaultBorderStyle },
    zIndex: 4,
    ...overrides,
  }
}

function createMemoRecord(overrides: Partial<Memo> & Pick<Memo, "id">): Memo {
  return {
    ...createDetachedMemo(overrides.id, "project-1", { x: 40, y: 220 }, 5),
    ...overrides,
  }
}

function createBaseDocument(): ProjectDocument {
  return {
    project: {
      id: "project-1",
      title: "Canvas Project",
      updatedAt: 100,
      revision: 1,
    },
    assets: [
      createAsset("asset-1", 400, 200),
      createAsset("asset-2", 300, 300),
    ],
    placements: [
      createPlacement({
        id: "placement-1",
        assetId: "asset-1",
        registrationOrder: 1,
        x: 20,
        y: 30,
        width: 200,
        height: 100,
        zIndex: 0,
      }),
      createPlacement({
        id: "placement-2",
        assetId: "asset-2",
        registrationOrder: 2,
        x: 260,
        y: 80,
        width: 150,
        height: 150,
        zIndex: 1,
      }),
      createPlacement({
        id: "placement-3",
        assetId: "asset-1",
        registrationOrder: 3,
        x: 480,
        y: 50,
        width: 120,
        height: 60,
        zIndex: 2,
      }),
    ],
    groups: [],
    memos: [
      createMemoRecord({
        id: "memo-1",
        x: 40,
        y: 260,
        width: 220,
        height: 140,
        zIndex: 3,
      }),
    ],
    memoUpdates: [
      {
        updateId: "update-1",
        memoId: "memo-1",
        payload: new Uint8Array([1, 2, 3]),
      },
    ],
  }
}

describe("applyDocumentMutation", () => {
  it("projects placement move, size, crop, label, border, opacity, and quality immutably", () => {
    const base = createBaseDocument()

    const moved = applyDocumentMutation(base, {
      kind: "updatePlacement",
      id: "placement-1",
      change: { kind: "position", x: 140, y: 190 },
    })
    expect(moved).not.toBe(base)
    expect(moved.placements[0].x).toBe(140)
    expect(moved.placements[0].y).toBe(190)
    expect(base.placements[0].x).toBe(20)
    expect(base.placements[0].y).toBe(30)

    const resized = applyDocumentMutation(moved, {
      kind: "updatePlacement",
      id: "placement-1",
      change: { kind: "size", width: 260, height: 130, dx: -10, dy: 15 },
    })
    expect(resized.placements[0]).toMatchObject({
      x: 130,
      y: 205,
      width: 260,
      height: 130,
    })

    const cropped = applyDocumentMutation(resized, {
      kind: "updatePlacement",
      id: "placement-1",
      change: {
        kind: "crop",
        width: 180,
        height: 90,
        dx: 20,
        dy: 10,
        crop: { x: 40, y: 20, width: 240, height: 120 },
      },
    })
    expect(cropped.placements[0]).toMatchObject({
      x: 150,
      y: 215,
      width: 180,
      height: 90,
      crop: { x: 40, y: 20, width: 240, height: 120 },
    })

    const labeled = applyDocumentMutation(cropped, {
      kind: "updatePlacementLabel",
      id: "placement-1",
      label: "  Reference A  ",
    })
    expect(labeled.placements[0].label).toBe("Reference A")

    const clearedLabel = applyDocumentMutation(labeled, {
      kind: "updatePlacementLabel",
      id: "placement-1",
      label: "   ",
    })
    expect(clearedLabel.placements[0].label).toBeUndefined()

    const bordered = applyDocumentMutation(clearedLabel, {
      kind: "updatePlacementBorder",
      id: "placement-1",
      border: { enabled: true, width: 4, color: "#EE5165" },
    })
    expect(bordered.placements[0].border).toEqual({
      enabled: true,
      width: 4,
      color: "#EE5165",
    })

    const transparent = applyDocumentMutation(bordered, {
      kind: "updatePlacementOpacity",
      id: "placement-1",
      opacity: 65,
    })
    expect(transparent.placements[0].opacity).toBe(65)

    const compressed = applyDocumentMutation(transparent, {
      kind: "updatePlacementQuality",
      id: "placement-1",
      quality: 72,
    })
    expect(compressed.placements[0].quality).toBe(72)

    const sameQuality = applyDocumentMutation(compressed, {
      kind: "updatePlacementQuality",
      id: "placement-1",
      quality: 72,
    })
    expect(sameQuality).toBe(compressed)
    expect(base.placements[0]).toMatchObject({
      x: 20,
      y: 30,
      width: 200,
      height: 100,
      opacity: defaultOpacity,
      quality: maximumQuality,
    })
  })

  it("preserves both axes when merging a tab width patch onto a document whose height was updated by another tab", () => {
    const base = createBaseDocument()
    const freeRatioDoc = applyDocumentMutation(base, {
      kind: "updatePlacement",
      id: "placement-1",
      change: { kind: "ratio", keepRatio: false },
    })
    const tabTwoLoaded = applyDocumentMutation(freeRatioDoc, {
      kind: "updatePlacement",
      id: "placement-1",
      change: { kind: "size", height: 185 },
    })

    const mergedBySize = applyDocumentMutation(tabTwoLoaded, {
      kind: "updatePlacement",
      id: "placement-1",
      change: { kind: "size", width: 310 },
    })
    expect(mergedBySize.placements[0].width).toBe(310)
    expect(mergedBySize.placements[0].height).toBe(185)

    const mergedByDimension = applyDocumentMutation(tabTwoLoaded, {
      kind: "updatePlacement",
      id: "placement-1",
      change: { kind: "dimension", dimension: "width", value: 295, mode: "free" },
    })
    expect(mergedByDimension.placements[0].width).toBe(295)
    expect(mergedByDimension.placements[0].height).toBe(185)
    expect(tabTwoLoaded.placements[0].width).toBe(200)
    expect(tabTwoLoaded.placements[0].height).toBe(185)
  })

  it("projects group creation, horizontal and vertical layout, resizing, styling, and ungrouping immutably", () => {
    const base = createBaseDocument()
    const group = createGroup({ id: "group-1", order: 1, zIndex: 7 })

    const grouped = applyDocumentMutation(base, {
      kind: "createGroup",
      group,
      placementIds: ["placement-1", "placement-2"],
    })
    expect(grouped.groups).toHaveLength(1)
    expect(grouped.groups?.[0].id).toBe("group-1")
    expect(grouped.placements[0]).toMatchObject({ groupId: "group-1", zIndex: 7 })
    expect(grouped.placements[1]).toMatchObject({ groupId: "group-1", zIndex: 7 })
    expect(grouped.placements[2].groupId).toBeUndefined()
    expect(base.groups).toHaveLength(0)

    const horizontal = applyDocumentMutation(grouped, {
      kind: "arrangeGroup",
      groupId: "group-1",
      direction: "horizontal",
    })
    expect(horizontal.placements[0]).toMatchObject({ x: 20, y: 30 })
    expect(horizontal.placements[1]).toMatchObject({
      x: (20 + 200) + groupLayoutGap,
      y: 30,
    })

    const vertical = applyDocumentMutation(horizontal, {
      kind: "arrangeGroup",
      groupId: "group-1",
      direction: "vertical",
    })
    expect(vertical.placements[0]).toMatchObject({ x: 20, y: 30 })
    expect(vertical.placements[1]).toMatchObject({
      x: 20,
      y: (30 + 100) + groupLayoutGap,
    })

    const styledGroup = applyDocumentMutation(
      applyDocumentMutation(vertical, {
        kind: "updateGroupLabel",
        groupId: "group-1",
        label: "  Character Sheet  ",
      }),
      {
        kind: "updateGroupBorder",
        groupId: "group-1",
        border: { enabled: true, width: 3, color: "#2563EB" },
      },
    )
    expect(styledGroup.groups?.[0].label).toBe("Character Sheet")
    expect(styledGroup.groups?.[0].border).toEqual({
      enabled: true,
      width: 3,
      color: "#2563EB",
    })

    const resizedGroup = applyDocumentMutation(styledGroup, {
      kind: "resizeGroup",
      groupId: "group-1",
      members: [
        { id: "placement-1", x: 10, y: 20, width: 240, height: 120 },
        { id: "placement-2", x: 10, y: 160, width: 180, height: 180 },
        { id: "placement-3", x: 999, y: 999, width: 50, height: 50 },
      ],
    })
    expect(resizedGroup.placements[0]).toMatchObject({ x: 10, y: 20, width: 240, height: 120 })
    expect(resizedGroup.placements[1]).toMatchObject({ x: 10, y: 160, width: 180, height: 180 })
    expect(resizedGroup.placements[2]).toMatchObject({ x: 480, y: 50, width: 120, height: 60 })

    const ungrouped = applyDocumentMutation(resizedGroup, {
      kind: "ungroup",
      groupId: "group-1",
    })
    expect(ungrouped.groups).toEqual([])
    expect(ungrouped.placements[0].groupId).toBeUndefined()
    expect(ungrouped.placements[1].groupId).toBeUndefined()
    expect(resizedGroup.groups).toHaveLength(1)
  })

  it("projects memo creation, movement, resizing, font size, and background color immutably", () => {
    const base = createBaseDocument()
    const createdMemo = createMemoRecord({ id: "memo-2", x: 300, y: 320, width: 180, height: 120, zIndex: 6 })

    const withMemo = applyDocumentMutation(base, {
      kind: "createMemo",
      memo: createdMemo,
    })
    expect(withMemo.memos).toHaveLength(2)
    expect(base.memos).toHaveLength(1)

    const moved = applyDocumentMutation(withMemo, {
      kind: "moveMemo",
      id: "memo-2",
      x: 345,
      y: 380,
    })
    expect(moved.memos[1]).toMatchObject({ x: 345, y: 380 })

    const resized = applyDocumentMutation(moved, {
      kind: "updateMemoSize",
      id: "memo-2",
      size: { width: 260, height: 190, dx: -15, dy: -10 },
    })
    expect(resized.memos[1]).toMatchObject({ x: 330, y: 370, width: 260, height: 190 })

    const recolored = applyDocumentMutation(
      applyDocumentMutation(resized, {
        kind: "updateMemoFontSize",
        id: "memo-2",
        fontSize: 22,
      }),
      {
        kind: "updateMemoBackgroundColor",
        id: "memo-2",
        backgroundColor: "#FEF3C7",
      },
    )
    expect(recolored.memos[1]).toMatchObject({
      fontSize: 22,
      backgroundColor: "#FEF3C7",
    })
    expect(withMemo.memos[1].backgroundColor).toBe(defaultMemoBackgroundColor)
  })

  it("projects pasted entries without duplicating existing identifiers", () => {
    const base = createBaseDocument()
    const pastedGroup = createGroup({ id: "group-copy", order: 1, zIndex: 8 })
    const pastedPlacement = createPlacement({
      id: "placement-copy",
      assetId: "asset-1",
      groupId: "group-copy",
      registrationOrder: 4,
      x: 90,
      y: 110,
      zIndex: 8,
    })
    const pastedMemo = createMemoRecord({ id: "memo-copy", x: 120, y: 340, zIndex: 9 })

    const pasted = applyDocumentMutation(base, {
      kind: "pasteEntries",
      groups: [pastedGroup],
      placements: [base.placements[0], pastedPlacement],
      memos: [base.memos[0], pastedMemo],
      memoUpdates: [
        base.memoUpdates[0],
        {
          updateId: "update-copy",
          memoId: "memo-copy",
          payload: new Uint8Array([9, 8]),
        },
      ],
    })

    expect(pasted.groups?.map((entry) => entry.id)).toEqual(["group-copy"])
    expect(pasted.placements.map((entry) => entry.id)).toEqual([
      "placement-1",
      "placement-2",
      "placement-3",
      "placement-copy",
    ])
    expect(pasted.memos.map((entry) => entry.id)).toEqual(["memo-1", "memo-copy"])
    expect(pasted.memoUpdates.map((entry) => entry.updateId)).toEqual(["update-1", "update-copy"])
    expect(base.placements).toHaveLength(3)
  })

  it("projects commitScene updates across placements, groups, and memos together", () => {
    const base = createBaseDocument()
    const grouped = applyDocumentMutation(base, {
      kind: "createGroup",
      group: createGroup({ id: "group-1", order: 1, zIndex: 6 }),
      placementIds: ["placement-1", "placement-2"],
    })

    const committed = applyDocumentMutation(grouped, {
      kind: "commitScene",
      changes: {
        placements: [
          { id: "placement-3", change: { kind: "position", x: 520, y: 95 } },
        ],
        groupResizes: [
          {
            groupId: "group-1",
            members: [
              { id: "placement-1", x: 30, y: 40, width: 220, height: 110 },
              { id: "placement-2", x: 270, y: 90, width: 165, height: 165 },
            ],
          },
        ],
        memoMoves: [{ id: "memo-1", x: 85, y: 310 }],
        memoSizes: [{ id: "memo-1", width: 280, height: 175 }],
      },
    })

    expect(committed.placements[0]).toMatchObject({ x: 30, y: 40, width: 220, height: 110 })
    expect(committed.placements[1]).toMatchObject({ x: 270, y: 90, width: 165, height: 165 })
    expect(committed.placements[2]).toMatchObject({ x: 520, y: 95 })
    expect(committed.memos[0]).toMatchObject({ x: 85, y: 310, width: 280, height: 175 })
  })

  it("deletes targeted objects, removes emptied groups automatically, cleans memo updates, and renumbers registrationOrder from 1 to N", () => {
    const base = createBaseDocument()
    const withTwoGroups = applyDocumentMutation(
      applyDocumentMutation(base, {
        kind: "createGroup",
        group: createGroup({ id: "group-1", order: 1, zIndex: 6 }),
        placementIds: ["placement-1"],
      }),
      {
        kind: "createGroup",
        group: createGroup({ id: "group-2", order: 2, zIndex: 7 }),
        placementIds: ["placement-2", "placement-3"],
      },
    )

    const afterDelete = applyDocumentMutation(withTwoGroups, {
      kind: "deleteObjects",
      targets: {
        placementIds: ["placement-1", "placement-2"],
        memoIds: ["memo-1"],
      },
    })

    expect(afterDelete.groups?.map((group) => group.id)).toEqual(["group-2"])
    expect(afterDelete.placements.map((placement) => ({
      id: placement.id,
      registrationOrder: placement.registrationOrder,
    }))).toEqual([{ id: "placement-3", registrationOrder: 1 }])
    expect(afterDelete.memos).toEqual([])
    expect(afterDelete.memoUpdates).toEqual([])
    expect(withTwoGroups.placements).toHaveLength(3)
    expect(withTwoGroups.groups).toHaveLength(2)
  })
})

describe("applyTransientDrafts", () => {
  it("projects placement border color, group border color, and memo background color drafts without mutating source", () => {
    const base = applyDocumentMutation(createBaseDocument(), {
      kind: "createGroup",
      group: createGroup({
        id: "group-1",
        order: 1,
        zIndex: 6,
        border: { enabled: true, width: 3, color: "#000000" },
      }),
      placementIds: ["placement-1", "placement-2"],
    })

    const emptyResult = applyTransientDrafts(base, new Map())
    expect(emptyResult).toBe(base)

    const drafts = new Map<string, TransientDraft>([
      ["placement:placement-1", { kind: "placementBorderColor", id: "placement-1", color: "#EE5165" }],
      ["group:group-1", { kind: "groupBorderColor", id: "group-1", color: "#2563EB" }],
      ["memo:memo-1", { kind: "memoBackgroundColor", id: "memo-1", color: "#DCFCE7" }],
    ])

    const projected = applyTransientDrafts(base, drafts)
    expect(projected).not.toBe(base)
    expect(projected.placements[0].border).toEqual({
      enabled: defaultBorderStyle.enabled,
      width: defaultBorderStyle.width,
      color: "#EE5165",
    })
    expect(projected.groups?.[0].border).toEqual({
      enabled: true,
      width: 3,
      color: "#2563EB",
    })
    expect(projected.memos[0].backgroundColor).toBe("#DCFCE7")
    expect(base.placements[0].border?.color).toBe(defaultBorderStyle.color)
    expect(base.groups?.[0].border?.color).toBe("#000000")
    expect(base.memos[0].backgroundColor).toBe(defaultMemoBackgroundColor)

    const unchanged = applyTransientDrafts(projected, drafts)
    expect(unchanged).toBe(projected)
  })
})
