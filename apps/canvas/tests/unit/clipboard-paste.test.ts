import assert from "node:assert/strict"
import { test } from "vitest"

import {
  createClipboardSnapshot,
  instantiateClipboardPaste,
  pasteCascadeScreenStep,
  rectsIntersect,
} from "@/entities/project/model/clipboard"
import type { ImageGroup, Memo, Placement } from "@/entities/project/model/records"

function makePlacement(overrides: Partial<Placement> & Pick<Placement, "id">): Placement {
  return {
    projectId: "project-1",
    assetId: `asset-${overrides.id}`,
    x: 0,
    y: 0,
    width: 100,
    height: 80,
    zIndex: 0,
    quality: 100,
    ...overrides,
  }
}

function createIdSequence(): () => string {
  let count = 0
  return () => {
    count += 1
    return `copy-${count}`
  }
}

test("visible source cascades repeatedly and wraps to stay inside the viewport", () => {
  const viewportWorld = { x: 0, y: 0, width: 400, height: 300 }
  const placement = makePlacement({
    id: "p1",
    registrationOrder: 1,
    label: "Cover",
    x: 100,
    y: 80,
  })
  const snapshot = createClipboardSnapshot([placement], [], [])
  assert.ok(snapshot !== undefined)

  const createId = createIdSequence()
  const first = instantiateClipboardPaste(
    snapshot,
    { placements: [placement], groups: [], memos: [] },
    viewportWorld,
    0,
    1,
    createId,
  )
  const second = instantiateClipboardPaste(
    snapshot,
    { placements: [placement], groups: [], memos: [] },
    viewportWorld,
    1,
    1,
    createId,
  )

  assert.equal(first.placements[0].x, 100 + pasteCascadeScreenStep)
  assert.equal(first.placements[0].y, 80 + pasteCascadeScreenStep)
  assert.equal(second.placements[0].x, 100 + pasteCascadeScreenStep * 2)
  assert.equal(second.placements[0].y, 80 + pasteCascadeScreenStep * 2)

  for (let pasteCount = 0; pasteCount < 15; pasteCount += 1) {
    const pasted = instantiateClipboardPaste(
      snapshot,
      { placements: [placement], groups: [], memos: [] },
      viewportWorld,
      pasteCount,
      1,
      createId,
    )
    assert.ok(rectsIntersect(pasted.pastedBounds, viewportWorld))
    assert.ok(pasted.pastedBounds.x >= viewportWorld.x)
    assert.ok(pasted.pastedBounds.y >= viewportWorld.y)
    assert.ok(
      pasted.pastedBounds.x + pasted.pastedBounds.width <= viewportWorld.x + viewportWorld.width,
    )
    assert.ok(
      pasted.pastedBounds.y + pasted.pastedBounds.height <= viewportWorld.y + viewportWorld.height,
    )
  }
})

test("offscreen source centers inside viewport on first paste and cascades on subsequent pastes", () => {
  const viewportWorld = { x: 200, y: 100, width: 600, height: 400 }
  const offscreen = makePlacement({
    id: "off-1",
    registrationOrder: 1,
    label: "Offscreen",
    x: -900,
    y: -600,
    width: 120,
    height: 80,
  })
  const snapshot = createClipboardSnapshot([offscreen], [], [])
  assert.ok(snapshot !== undefined)
  assert.equal(rectsIntersect(snapshot.sourceBounds, viewportWorld), false)

  const createId = createIdSequence()
  const first = instantiateClipboardPaste(
    snapshot,
    { placements: [offscreen], groups: [], memos: [] },
    viewportWorld,
    0,
    1,
    createId,
  )
  const second = instantiateClipboardPaste(
    snapshot,
    { placements: [offscreen], groups: [], memos: [] },
    viewportWorld,
    1,
    1,
    createId,
  )
  const third = instantiateClipboardPaste(
    snapshot,
    { placements: [offscreen], groups: [], memos: [] },
    viewportWorld,
    2,
    1,
    createId,
  )

  assert.equal(first.pastedBounds.x + first.pastedBounds.width / 2, 500)
  assert.equal(first.pastedBounds.y + first.pastedBounds.height / 2, 300)
  assert.ok(rectsIntersect(first.pastedBounds, viewportWorld))
  assert.equal(second.pastedBounds.x, first.pastedBounds.x + pasteCascadeScreenStep)
  assert.equal(second.pastedBounds.y, first.pastedBounds.y + pasteCascadeScreenStep)
  assert.equal(third.pastedBounds.x, first.pastedBounds.x + pasteCascadeScreenStep * 2)
  assert.equal(third.pastedBounds.y, first.pastedBounds.y + pasteCascadeScreenStep * 2)
})

test("paste keeps original labels verbatim, remaps group and member IDs, and increments registrationOrder sequentially", () => {
  const existingGroups: ImageGroup[] = [
    { id: "g1", projectId: "project-1", order: 2, label: "Group Alpha", zIndex: 4 },
  ]
  const existingPlacements: Placement[] = [
    makePlacement({
      id: "p1",
      assetId: "asset-a",
      groupId: "g1",
      registrationOrder: 3,
      label: "Photo A",
      x: 20,
      y: 40,
      zIndex: 2,
    }),
    makePlacement({
      id: "p2",
      assetId: "asset-b",
      groupId: "g1",
      registrationOrder: 5,
      label: "Photo B",
      x: 140,
      y: 40,
      zIndex: 3,
    }),
  ]
  const existingMemos: Memo[] = [
    {
      id: "m1",
      projectId: "project-1",
      placementId: "p1",
      side: "bottom",
      width: 100,
      height: 40,
      zIndex: 2,
    },
  ]

  const snapshot = createClipboardSnapshot(existingPlacements, existingGroups, existingMemos)
  assert.ok(snapshot !== undefined)

  const pasted = instantiateClipboardPaste(
    snapshot,
    { placements: existingPlacements, groups: existingGroups, memos: existingMemos },
    { x: 0, y: 0, width: 800, height: 600 },
    0,
    1,
    createIdSequence(),
  )

  assert.equal(pasted.groups.length, 1)
  assert.notEqual(pasted.groups[0].id, "g1")
  assert.equal(pasted.groups[0].label, "Group Alpha")
  assert.equal(pasted.groups[0].order, 3)
  assert.ok(pasted.groups[0].zIndex > 4)

  assert.equal(pasted.placements.length, 2)
  assert.notEqual(pasted.placements[0].id, "p1")
  assert.notEqual(pasted.placements[1].id, "p2")
  assert.equal(pasted.placements[0].assetId, "asset-a")
  assert.equal(pasted.placements[1].assetId, "asset-b")
  assert.equal(pasted.placements[0].label, "Photo A")
  assert.equal(pasted.placements[1].label, "Photo B")
  assert.equal(pasted.placements[0].groupId, pasted.groups[0].id)
  assert.equal(pasted.placements[1].groupId, pasted.groups[0].id)
  assert.equal(pasted.placements[0].registrationOrder, 6)
  assert.equal(pasted.placements[1].registrationOrder, 7)
  assert.ok(pasted.placements[0].zIndex > 4)
  assert.ok(pasted.placements[1].zIndex > 4)

  assert.equal(pasted.memos.length, 1)
  assert.notEqual(pasted.memos[0].id, "m1")
  assert.equal(pasted.memos[0].placementId, pasted.placements[0].id)
})
