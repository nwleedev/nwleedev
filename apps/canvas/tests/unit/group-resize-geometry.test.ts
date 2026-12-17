import assert from "node:assert/strict"
import { test } from "vitest"

import {
  createGroupResizeSnapshot,
  minimumMemberFrameSize,
  resizeGroupMembers,
} from "@/entities/project/model/group-resize"
import type { Placement } from "@/entities/project/model/records"

function makePlacement(overrides: Partial<Placement> & Pick<Placement, "id">): Placement {
  return {
    projectId: "project-1",
    assetId: `asset-${overrides.id}`,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    zIndex: 0,
    quality: 100,
    ...overrides,
  }
}

test("snapshot proportional corner resize fixes opposite corner without distorting scale with badge height", () => {
  const first = makePlacement({
    id: "p1",
    groupId: "g1",
    registrationOrder: 1,
    label: "First",
    x: 100,
    y: 120,
    width: 100,
    height: 80,
    zIndex: 0,
  })
  const second = makePlacement({
    id: "p2",
    groupId: "g1",
    registrationOrder: 2,
    label: "Second",
    x: 240,
    y: 140,
    width: 60,
    height: 40,
    zIndex: 1,
  })

  const snapshot = createGroupResizeSnapshot([first, second])
  assert.ok(snapshot !== undefined)
  assert.deepEqual(snapshot.imageBounds, { x: 100, y: 120, width: 200, height: 80 })
  assert.ok(snapshot.contentBounds.y < snapshot.imageBounds.y)
  assert.ok(snapshot.contentBounds.height > snapshot.imageBounds.height)

  const bottomRightResized = resizeGroupMembers(snapshot, "bottom-right", { x: 0, y: 40 })
  assert.deepEqual(
    bottomRightResized.map(({ x, y, width, height }) => ({ x, y, width, height })),
    [
      { x: 100, y: 120, width: 150, height: 120 },
      { x: 310, y: 150, width: 90, height: 60 },
    ],
  )

  const topLeftResized = resizeGroupMembers(snapshot, "top-left", { x: -100, y: -40 })
  assert.deepEqual(
    topLeftResized.map(({ x, y, width, height }) => ({ x, y, width, height })),
    [
      { x: 0, y: 80, width: 150, height: 120 },
      { x: 210, y: 110, width: 90, height: 60 },
    ],
  )
  assert.equal(topLeftResized[1].x + topLeftResized[1].width, 300)
  assert.equal(topLeftResized[0].y + topLeftResized[0].height, 200)
})

test("minimum 1px member clamps the whole group scale while preserving relative ratios", () => {
  const large = makePlacement({ id: "large", x: 0, y: 0, width: 100, height: 100, zIndex: 0 })
  const small = makePlacement({ id: "small", x: 120, y: 20, width: 20, height: 10, zIndex: 1 })
  const snapshot = createGroupResizeSnapshot([large, small])
  assert.ok(snapshot !== undefined)

  const cornerClamped = resizeGroupMembers(snapshot, "bottom-right", { x: -139, y: -99 })
  assert.equal(cornerClamped[0].width, 10)
  assert.equal(cornerClamped[0].height, 10)
  assert.equal(cornerClamped[1].width, 2)
  assert.equal(cornerClamped[1].height, minimumMemberFrameSize)
  assert.equal(cornerClamped[0].width / cornerClamped[1].width, 5)
  assert.equal(cornerClamped[0].height / cornerClamped[1].height, 10)

  const edgeClamped = resizeGroupMembers(snapshot, "right", { x: -139, y: 0 })
  assert.equal(edgeClamped[0].width, 5)
  assert.equal(edgeClamped[0].height, 100)
  assert.equal(edgeClamped[1].width, minimumMemberFrameSize)
  assert.equal(edgeClamped[1].height, 10)
})

test("group resize preserves member crop, metadata, and free non-arranged layout", () => {
  const cropA = { x: 10, y: 20, width: 50, height: 30 }
  const cropB = { x: 0, y: 0, width: 80, height: 80 }
  const first = makePlacement({
    id: "free-1",
    groupId: "g-free",
    registrationOrder: 1,
    label: "Hero",
    border: { enabled: true, width: 2, color: "#112233" },
    keepRatio: false,
    crop: cropA,
    x: 40,
    y: 80,
    width: 100,
    height: 60,
    zIndex: 0,
  })
  const second = makePlacement({
    id: "free-2",
    groupId: "g-free",
    registrationOrder: 2,
    crop: cropB,
    x: 90,
    y: 50,
    width: 80,
    height: 80,
    zIndex: 1,
  })

  const snapshot = createGroupResizeSnapshot([first, second])
  assert.ok(snapshot !== undefined)

  const resized = resizeGroupMembers(snapshot, "top-right", { x: 65, y: -45 })
  assert.deepEqual(resized[0].crop, cropA)
  assert.deepEqual(resized[1].crop, cropB)
  assert.notEqual(resized[0].crop, cropA)
  assert.equal(resized[0].label, "Hero")
  assert.deepEqual(resized[0].border, { enabled: true, width: 2, color: "#112233" })
  assert.equal(resized[0].keepRatio, false)
  assert.equal(resized[0].groupId, "g-free")
  assert.notEqual(resized[0].x, resized[1].x)
  assert.notEqual(resized[0].y, resized[1].y)
})
