import assert from "node:assert/strict"
import { test } from "vitest"

import { outsideBadgeRect } from "@/entities/project/model/border-geometry"
import { applyPlacementGeometry, attachedMemoRect, resizeMemo, resizePlacementAtWidth, resizePlacementDimension } from "@/entities/project/model/geometry"
import { arrangeGroup, groupContentBounds, groupLayoutGap } from "@/entities/project/model/group-layout"
import { resolvePlacementBadgeLabel } from "@/entities/project/model/registration-order"
import { memoSizeAtEdge, resizeImageCorner, resizeImageEdge } from "@/widgets/editor-canvas/model/resize-edge"

test("placement width can exceed the original and keeps the current ratio when locked", () => {
  const stretched = { width: 160, height: 90 }
  assert.deepEqual(resizePlacementAtWidth(stretched, 640), { width: 640, height: 360 })
  assert.deepEqual(resizePlacementAtWidth({ ...stretched, keepRatio: false }, 640), { width: 640, height: 90 })
  assert.throws(() => resizePlacementAtWidth(stretched, Infinity))
  assert.throws(() => resizePlacementAtWidth(stretched, 0))
})

test("dimension input resizes from the upper-left corner using the current placement ratio", () => {
  const placement = { id: "image", projectId: "project", assetId: "asset", x: -24, y: 31, width: 160, height: 90, keepRatio: true, zIndex: 0, quality: 100 }

  const fromWidth = applyPlacementGeometry(placement, { kind: "size", ...resizePlacementDimension(placement, "width", 240) })
  const fromHeight = applyPlacementGeometry(placement, { kind: "size", ...resizePlacementDimension(placement, "height", 180) })
  const unlocked = resizePlacementDimension({ ...placement, keepRatio: false }, "height", 150)

  assert.deepEqual({ x: fromWidth.x, y: fromWidth.y, width: fromWidth.width, height: fromWidth.height }, { x: -24, y: 31, width: 240, height: 135 })
  assert.deepEqual({ x: fromHeight.x, y: fromHeight.y, width: fromHeight.width, height: fromHeight.height }, { x: -24, y: 31, width: 320, height: 180 })
  assert.deepEqual(unlocked, { width: 160, height: 150 })
  assert.throws(() => resizePlacementDimension(placement, "height", 0))
})

test("leaving crop mode preserves saved source pixels until restoring the original", () => {
  const crop = { x: 50, y: 25, width: 300, height: 225 }
  const placement = { id: "image", projectId: "project", assetId: "asset", x: -24, y: 31, width: 120, height: 90, keepRatio: false, crop, zIndex: 0, quality: 100 }
  const ratioChanged = applyPlacementGeometry(placement, { kind: "ratio", keepRatio: true })
  const resized = applyPlacementGeometry(ratioChanged, { kind: "size", width: 240, height: 180 })
  const restored = applyPlacementGeometry(resized, { kind: "restore", size: { width: 400, height: 300 } })

  assert.deepEqual(ratioChanged.crop, crop)
  assert.deepEqual(resized.crop, crop)
  assert.deepEqual({ x: restored.x, y: restored.y, width: restored.width, height: restored.height, crop: restored.crop }, { x: -24, y: 31, width: 400, height: 300, crop: undefined })
})

test("a diagonal memo drag changes only its outward thickness and keeps the image fixed", () => {
  const image = Object.freeze({ x: -20, y: 10, width: 120, height: 100 })
  const cases = [
    ["top", { x: 90, y: -50 }, { x: image.x, y: -50, width: image.width, height: 60 }],
    ["right", { x: 200, y: 90 }, { x: 100, y: image.y, width: 100, height: image.height }],
    ["bottom", { x: 90, y: 170 }, { x: image.x, y: 110, width: image.width, height: 60 }],
    ["left", { x: -120, y: 90 }, { x: -120, y: image.y, width: 100, height: image.height }],
  ] as const

  for (const [side, point, expected] of cases) {
    const memo = { id: "memo", placementId: "image", side, width: 42, height: 71 }
    const size = memoSizeAtEdge(image, side, point)
    const changed = side === "left" || side === "right" ? { width: expected.width } : { height: expected.height }
    assert.deepEqual(size, changed, side)
    const resized = resizeMemo(memo, size)
    assert.deepEqual(resized, { ...memo, ...changed }, side)
    assert.deepEqual(attachedMemoRect(image, resized), expected, side)
  }
})

test("memo attachment follows an image resize on all four sides and preserves outward thickness", () => {
  const frame = { x: -90, y: 12, width: 320, height: 240, keepRatio: false }
  const resized = resizeImageCorner(frame, "left", "bottom", { x: -20, y: -30 })
  const resizedFrame = { x: frame.x + resized.dx, y: frame.y + resized.dy, width: resized.width, height: resized.height }

  for (const image of [frame, resizedFrame]) {
    const { x, y, width, height } = image
    const memo = { width: 42, height: 71 }
    assert.deepEqual(attachedMemoRect(image, { ...memo, side: "top" }), { x, y: y - 71, width, height: 71 })
    assert.deepEqual(attachedMemoRect(image, { ...memo, side: "bottom" }), { x, y: y + height, width, height: 71 })
    assert.deepEqual(attachedMemoRect(image, { ...memo, side: "left" }), { x: x - 42, y, width: 42, height })
    assert.deepEqual(attachedMemoRect(image, { ...memo, side: "right" }), { x: x + width, y, width: 42, height })
  }
})

test("image edge resize fixes the opposite edge and respects the ratio lock", () => {
  const frame = { width: 120, height: 90, keepRatio: false }
  assert.deepEqual(resizeImageEdge(frame, "left", 20), { width: 100, height: 90, dx: 20, dy: 0 })
  assert.deepEqual(resizeImageEdge(frame, "right", 20), { width: 140, height: 90, dx: 0, dy: 0 })
  assert.deepEqual(resizeImageEdge(frame, "top", 30), { width: 120, height: 60, dx: 0, dy: 30 })
  assert.deepEqual(resizeImageEdge(frame, "bottom", 30), { width: 120, height: 120, dx: 0, dy: 0 })
  assert.deepEqual(resizeImageEdge({ ...frame, keepRatio: true }, "top", 30), { width: 80, height: 60, dx: 0, dy: 30 })
})

test("a locked image corner resize preserves the ratio and fixes the opposite corner", () => {
  const frame = { width: 120, height: 90, keepRatio: true }
  const cases = [
    ["left", "top", { x: -75, y: -25 }, { dx: -60, dy: -45 }],
    ["right", "top", { x: 75, y: -25 }, { dx: 0, dy: -45 }],
    ["left", "bottom", { x: -75, y: 25 }, { dx: -60, dy: 0 }],
    ["right", "bottom", { x: 75, y: 25 }, { dx: 0, dy: 0 }],
  ] as const

  for (const [horizontal, vertical, delta, offset] of cases) {
    const resized = resizeImageCorner(frame, horizontal, vertical, delta)
    assert.deepEqual(resized, { width: 180, height: 135, ...offset }, `${vertical}-${horizontal}`)
  }
})

test("an unlocked image corner can shrink one axis and grow the other", () => {
  const frame = { width: 120, height: 90, keepRatio: false }
  const resized = resizeImageCorner(frame, "right", "top", { x: -25, y: -30 })

  assert.deepEqual(resized, { width: 95, height: 120, dx: 0, dy: -30 })
})

test("group arrangement aligns members horizontally or vertically with fixed gap and groupContentBounds encloses outside badges", () => {
  const p1 = {
    id: "p1",
    projectId: "project",
    assetId: "a1",
    registrationOrder: 1,
    label: "One",
    x: 200,
    y: 80,
    width: 100,
    height: 60,
    zIndex: 0,
    quality: 100,
  }
  const p2 = {
    id: "p2",
    projectId: "project",
    assetId: "a2",
    registrationOrder: 2,
    label: "Two",
    x: 50,
    y: 120,
    width: 80,
    height: 90,
    zIndex: 1,
    quality: 100,
  }
  const p3 = {
    id: "p3",
    projectId: "project",
    assetId: "a3",
    registrationOrder: 3,
    label: "Three",
    x: 320,
    y: 50,
    width: 70,
    height: 40,
    zIndex: 2,
    quality: 100,
  }

  const horizontal = arrangeGroup([p1, p2, p3], "horizontal")
  assert.deepEqual(
    horizontal.map(({ id, x, y, width, height }) => ({ id, x, y, width, height })),
    [
      { id: "p2", x: 50, y: 50, width: 80, height: 90 },
      { id: "p1", x: 50 + 80 + groupLayoutGap, y: 50, width: 100, height: 60 },
      { id: "p3", x: 50 + 80 + groupLayoutGap + 100 + groupLayoutGap, y: 50, width: 70, height: 40 },
    ],
  )

  const vertical = arrangeGroup([p1, p2, p3], "vertical")
  assert.deepEqual(
    vertical.map(({ id, x, y, width, height }) => ({ id, x, y, width, height })),
    [
      { id: "p3", x: 50, y: 50, width: 70, height: 40 },
      { id: "p1", x: 50, y: 50 + 40 + groupLayoutGap, width: 100, height: 60 },
      { id: "p2", x: 50, y: 50 + 40 + groupLayoutGap + 60 + groupLayoutGap, width: 80, height: 90 },
    ],
  )

  const bounds = groupContentBounds(horizontal)
  assert.ok(bounds !== undefined)
  for (const member of horizontal) {
    const badge = outsideBadgeRect(member, resolvePlacementBadgeLabel(member))
    assert.ok(bounds.x <= member.x)
    assert.ok(bounds.y <= member.y)
    assert.ok(bounds.x + bounds.width >= member.x + member.width)
    assert.ok(bounds.y + bounds.height >= member.y + member.height)
    assert.ok(bounds.x <= badge.x)
    assert.ok(bounds.y <= badge.y)
    assert.ok(bounds.x + bounds.width >= badge.x + badge.width)
    assert.ok(bounds.y + bounds.height >= badge.y + badge.height)
  }
})
