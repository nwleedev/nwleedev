import assert from "node:assert/strict"
import { test } from "vitest"

import {
  createGroupResizeSnapshot,
  groupImageBounds,
  minimumMemberFrameSize,
  resizeGroupMembers,
  type GroupResizeHandle,
  type Placement,
} from "@/entities/project"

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

function assertClose(actual: number, expected: number, epsilon = 1e-9): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`,
  )
}

function boundsOf(members: readonly Placement[]) {
  const bounds = groupImageBounds(members)
  assert.ok(bounds !== undefined)
  return bounds
}

test("corner handles use diagonal orthogonal projection anchored at the opposite corner", () => {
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

  const bottomRightDiagonal = resizeGroupMembers(snapshot, "bottom-right", { x: 100, y: 40 })
  assert.deepEqual(
    bottomRightDiagonal.map(({ x, y, width, height }) => ({ x, y, width, height })),
    [
      { x: 100, y: 120, width: 150, height: 120 },
      { x: 310, y: 150, width: 90, height: 60 },
    ],
  )
  const bottomRightBounds = boundsOf(bottomRightDiagonal)
  assertClose(bottomRightBounds.x, 100)
  assertClose(bottomRightBounds.y, 120)
  assertClose(bottomRightBounds.x + bottomRightBounds.width, 400)
  assertClose(bottomRightBounds.y + bottomRightBounds.height, 240)

  const topLeftDiagonal = resizeGroupMembers(snapshot, "top-left", { x: -100, y: -40 })
  assert.deepEqual(
    topLeftDiagonal.map(({ x, y, width, height }) => ({ x, y, width, height })),
    [
      { x: 0, y: 80, width: 150, height: 120 },
      { x: 210, y: 110, width: 90, height: 60 },
    ],
  )
  const topLeftBounds = boundsOf(topLeftDiagonal)
  assertClose(topLeftBounds.x, 0)
  assertClose(topLeftBounds.y, 80)
  assertClose(topLeftBounds.x + topLeftBounds.width, 300)
  assertClose(topLeftBounds.y + topLeftBounds.height, 200)

  const topRightDiagonal = resizeGroupMembers(snapshot, "top-right", { x: 100, y: -40 })
  const topRightBounds = boundsOf(topRightDiagonal)
  assertClose(topRightBounds.x, 100)
  assertClose(topRightBounds.y + topRightBounds.height, 200)
  assertClose(topRightBounds.x + topRightBounds.width, 400)
  assertClose(topRightBounds.y, 80)

  const bottomLeftDiagonal = resizeGroupMembers(snapshot, "bottom-left", { x: -100, y: 40 })
  const bottomLeftBounds = boundsOf(bottomLeftDiagonal)
  assertClose(bottomLeftBounds.x + bottomLeftBounds.width, 300)
  assertClose(bottomLeftBounds.y, 120)
  assertClose(bottomLeftBounds.x, 0)
  assertClose(bottomLeftBounds.y + bottomLeftBounds.height, 240)

  const projectedScale = ((200 * 200) + (120 * 80)) / ((200 * 200) + (80 * 80))
  const bottomRightOffAxis = resizeGroupMembers(snapshot, "bottom-right", { x: 0, y: 40 })
  assertClose(bottomRightOffAxis[0].x, 100)
  assertClose(bottomRightOffAxis[0].y, 120)
  assertClose(bottomRightOffAxis[0].width, 100 * projectedScale)
  assertClose(bottomRightOffAxis[0].height, 80 * projectedScale)
  assertClose(bottomRightOffAxis[1].x, 100 + (140 * projectedScale))
  assertClose(bottomRightOffAxis[1].y, 120 + (20 * projectedScale))
  assertClose(bottomRightOffAxis[1].width, 60 * projectedScale)
  assertClose(bottomRightOffAxis[1].height, 40 * projectedScale)
})

test("corner handle projection changes scale continuously without reverse jumps across diagonal and opposing axes", () => {
  const first = makePlacement({ id: "c1", x: 100, y: 120, width: 100, height: 80, zIndex: 0 })
  const second = makePlacement({ id: "c2", x: 240, y: 140, width: 60, height: 40, zIndex: 1 })
  const snapshot = createGroupResizeSnapshot([first, second])
  assert.ok(snapshot !== undefined)

  const diagonalSquared = (200 * 200) + (80 * 80)
  const expectedUnitStepY = 80 / diagonalSquared

  const opposingAxisScales: number[] = []
  for (let dy = -25; dy <= -15; dy += 1) {
    const resized = resizeGroupMembers(snapshot, "bottom-right", { x: 50, y: dy })
    opposingAxisScales.push(resized[0].width / first.width)
  }
  for (let index = 1; index < opposingAxisScales.length; index += 1) {
    const step = opposingAxisScales[index] - opposingAxisScales[index - 1]
    assert.ok(step > 0)
    assertClose(step, expectedUnitStepY)
  }

  const diagonalCrossingScales: number[] = []
  for (let dy = -30; dy >= -50; dy -= 2) {
    const resized = resizeGroupMembers(snapshot, "top-left", { x: -100, y: dy })
    diagonalCrossingScales.push(resized[0].width / first.width)
  }
  for (let index = 1; index < diagonalCrossingScales.length; index += 1) {
    const step = diagonalCrossingScales[index] - diagonalCrossingScales[index - 1]
    assert.ok(step > 0)
    assertClose(step, expectedUnitStepY * 2)
  }
})

test("protruding long-label badge changes contentBounds without affecting imageBounds or resize geometry", () => {
  const longLabel = "VeryLongMemberBadgeLabelExceedingSixtyPixels"
  const plainFirst = makePlacement({
    id: "p1",
    groupId: "g-plain",
    registrationOrder: 1,
    x: 100,
    y: 120,
    width: 100,
    height: 80,
    zIndex: 0,
  })
  const plainSecond = makePlacement({
    id: "p2",
    groupId: "g-plain",
    registrationOrder: 2,
    x: 240,
    y: 140,
    width: 60,
    height: 40,
    zIndex: 1,
  })
  const labeledSecond = {
    ...plainSecond,
    label: longLabel,
  }

  const plainSnapshot = createGroupResizeSnapshot([plainFirst, plainSecond])
  const labeledSnapshot = createGroupResizeSnapshot([plainFirst, labeledSecond])
  assert.ok(plainSnapshot !== undefined)
  assert.ok(labeledSnapshot !== undefined)

  assert.deepEqual(labeledSnapshot.imageBounds, plainSnapshot.imageBounds)
  const labeledContentRight = labeledSnapshot.contentBounds.x + labeledSnapshot.contentBounds.width
  const labeledImageRight = labeledSnapshot.imageBounds.x + labeledSnapshot.imageBounds.width
  assert.ok(labeledContentRight > labeledImageRight)
  assert.ok(labeledSnapshot.contentBounds.width > labeledSnapshot.imageBounds.width)

  const cases: readonly { handle: GroupResizeHandle; delta: { x: number; y: number } }[] = [
    { handle: "bottom-right", delta: { x: 80, y: 30 } },
    { handle: "top-left", delta: { x: -60, y: -24 } },
    { handle: "right", delta: { x: 100, y: 15 } },
    { handle: "bottom", delta: { x: -20, y: 40 } },
  ]
  for (const { handle, delta } of cases) {
    const plainResized = resizeGroupMembers(plainSnapshot, handle, delta)
    const labeledResized = resizeGroupMembers(labeledSnapshot, handle, delta)
    assert.deepEqual(
      labeledResized.map(({ x, y, width, height }) => ({ x, y, width, height })),
      plainResized.map(({ x, y, width, height }) => ({ x, y, width, height })),
    )
  }
})

test("all four edge handles enforce uniform scaling anchored at the opposite edge center", () => {
  const first = makePlacement({ id: "e1", x: 100, y: 120, width: 100, height: 80, zIndex: 0 })
  const second = makePlacement({ id: "e2", x: 240, y: 140, width: 60, height: 40, zIndex: 1 })
  const snapshot = createGroupResizeSnapshot([first, second])
  assert.ok(snapshot !== undefined)

  const initialSpacingX = second.x - first.x
  const initialSpacingY = second.y - first.y
  const initialCenterX = snapshot.imageBounds.x + (snapshot.imageBounds.width / 2)
  const initialCenterY = snapshot.imageBounds.y + (snapshot.imageBounds.height / 2)

  const rightResized = resizeGroupMembers(snapshot, "right", { x: 100, y: 35 })
  const rightBounds = boundsOf(rightResized)
  assertClose(rightBounds.x, 100)
  assertClose(rightBounds.x + rightBounds.width, 400)
  assertClose(rightBounds.y + (rightBounds.height / 2), initialCenterY)
  assertClose(rightResized[0].width, first.width * 1.5)
  assertClose(rightResized[0].height, first.height * 1.5)
  assertClose(rightResized[1].width, second.width * 1.5)
  assertClose(rightResized[1].height, second.height * 1.5)
  assertClose(rightResized[1].x - rightResized[0].x, initialSpacingX * 1.5)
  assertClose(rightResized[1].y - rightResized[0].y, initialSpacingY * 1.5)

  const leftResized = resizeGroupMembers(snapshot, "left", { x: -50, y: -20 })
  const leftBounds = boundsOf(leftResized)
  assertClose(leftBounds.x, 50)
  assertClose(leftBounds.x + leftBounds.width, 300)
  assertClose(leftBounds.y + (leftBounds.height / 2), initialCenterY)
  assertClose(leftResized[0].width, first.width * 1.25)
  assertClose(leftResized[0].height, first.height * 1.25)
  assertClose(leftResized[1].width, second.width * 1.25)
  assertClose(leftResized[1].height, second.height * 1.25)
  assertClose(leftResized[1].x - leftResized[0].x, initialSpacingX * 1.25)
  assertClose(leftResized[1].y - leftResized[0].y, initialSpacingY * 1.25)

  const bottomResized = resizeGroupMembers(snapshot, "bottom", { x: 40, y: 40 })
  const bottomBounds = boundsOf(bottomResized)
  assertClose(bottomBounds.y, 120)
  assertClose(bottomBounds.y + bottomBounds.height, 240)
  assertClose(bottomBounds.x + (bottomBounds.width / 2), initialCenterX)
  assertClose(bottomResized[0].width, first.width * 1.5)
  assertClose(bottomResized[0].height, first.height * 1.5)
  assertClose(bottomResized[1].width, second.width * 1.5)
  assertClose(bottomResized[1].height, second.height * 1.5)
  assertClose(bottomResized[1].x - bottomResized[0].x, initialSpacingX * 1.5)
  assertClose(bottomResized[1].y - bottomResized[0].y, initialSpacingY * 1.5)

  const topResized = resizeGroupMembers(snapshot, "top", { x: -30, y: -20 })
  const topBounds = boundsOf(topResized)
  assertClose(topBounds.y, 100)
  assertClose(topBounds.y + topBounds.height, 200)
  assertClose(topBounds.x + (topBounds.width / 2), initialCenterX)
  assertClose(topResized[0].width, first.width * 1.25)
  assertClose(topResized[0].height, first.height * 1.25)
  assertClose(topResized[1].width, second.width * 1.25)
  assertClose(topResized[1].height, second.height * 1.25)
  assertClose(topResized[1].x - topResized[0].x, initialSpacingX * 1.25)
  assertClose(topResized[1].y - topResized[0].y, initialSpacingY * 1.25)
})

test("minimum 1px member clamps the whole group uniformly on both corner and edge handles while keeping anchors fixed", () => {
  const large = makePlacement({ id: "large", x: 0, y: 0, width: 100, height: 100, zIndex: 0 })
  const small = makePlacement({ id: "small", x: 120, y: 20, width: 20, height: 10, zIndex: 1 })
  const snapshot = createGroupResizeSnapshot([large, small])
  assert.ok(snapshot !== undefined)

  const cornerClamped = resizeGroupMembers(snapshot, "bottom-right", { x: -139, y: -99 })
  const cornerBounds = boundsOf(cornerClamped)
  assertClose(cornerBounds.x, 0)
  assertClose(cornerBounds.y, 0)
  assertClose(cornerClamped[0].width, 10)
  assertClose(cornerClamped[0].height, 10)
  assertClose(cornerClamped[1].width, 2)
  assertClose(cornerClamped[1].height, minimumMemberFrameSize)
  assertClose(cornerClamped[0].width / cornerClamped[0].height, 1)
  assertClose(cornerClamped[1].width / cornerClamped[1].height, 2)

  const topLeftClamped = resizeGroupMembers(snapshot, "top-left", { x: 139, y: 99 })
  const topLeftBounds = boundsOf(topLeftClamped)
  assertClose(topLeftBounds.x + topLeftBounds.width, 140)
  assertClose(topLeftBounds.y + topLeftBounds.height, 100)
  assertClose(topLeftClamped[0].width, 10)
  assertClose(topLeftClamped[0].height, 10)
  assertClose(topLeftClamped[1].width, 2)
  assertClose(topLeftClamped[1].height, minimumMemberFrameSize)

  const rightClamped = resizeGroupMembers(snapshot, "right", { x: -139, y: 0 })
  const rightBounds = boundsOf(rightClamped)
  assertClose(rightBounds.x, 0)
  assertClose(rightBounds.y + (rightBounds.height / 2), 50)
  assertClose(rightClamped[0].width, 10)
  assertClose(rightClamped[0].height, 10)
  assertClose(rightClamped[1].width, 2)
  assertClose(rightClamped[1].height, minimumMemberFrameSize)
  assertClose(rightClamped[0].width / rightClamped[0].height, 1)
  assertClose(rightClamped[1].width / rightClamped[1].height, 2)

  const topClamped = resizeGroupMembers(snapshot, "top", { x: 0, y: 99 })
  const topBounds = boundsOf(topClamped)
  assertClose(topBounds.y + topBounds.height, 100)
  assertClose(topBounds.x + (topBounds.width / 2), 70)
  assertClose(topClamped[0].width, 10)
  assertClose(topClamped[0].height, 10)
  assertClose(topClamped[1].width, 2)
  assertClose(topClamped[1].height, minimumMemberFrameSize)
  assertClose(topClamped[0].width / topClamped[0].height, 1)
  assertClose(topClamped[1].width / topClamped[1].height, 2)
})

test("group resize preserves member aspect ratio, crop, metadata, and free layout even when keepRatio is false", () => {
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

  const handles: readonly { handle: GroupResizeHandle; delta: { x: number; y: number } }[] = [
    { handle: "top-right", delta: { x: 65, y: -45 } },
    { handle: "right", delta: { x: 52, y: 0 } },
    { handle: "bottom", delta: { x: 0, y: 36 } },
  ]

  for (const { handle, delta } of handles) {
    const resized = resizeGroupMembers(snapshot, handle, delta)
    assert.deepEqual(resized[0].crop, cropA)
    assert.deepEqual(resized[1].crop, cropB)
    assert.equal(resized[0].label, "Hero")
    assert.deepEqual(resized[0].border, { enabled: true, width: 2, color: "#112233" })
    assert.equal(resized[0].keepRatio, false)
    assert.equal(resized[0].groupId, "g-free")
    assert.equal(resized[1].groupId, "g-free")
    assert.notEqual(resized[0].x, resized[1].x)
    assert.notEqual(resized[0].y, resized[1].y)
    assertClose(resized[0].width / resized[0].height, first.width / first.height)
    assertClose(resized[1].width / resized[1].height, second.width / second.height)
  }
})
