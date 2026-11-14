import assert from "node:assert/strict"
import { test } from "node:test"

import { attachedMemoRect, resizePlacementAtWidth } from "../src/entities/project/model/geometry.ts"
import { memoSizeAtEdge, resizeImageEdge } from "../src/widgets/editor-canvas/model/resize-edge.ts"

test("placement width can exceed the original and keeps the current ratio when locked", () => {
  const stretched = { width: 160, height: 90 }
  assert.deepEqual(resizePlacementAtWidth(stretched, 640), { width: 640, height: 360 })
  assert.deepEqual(resizePlacementAtWidth({ ...stretched, keepRatio: false }, 640), { width: 640, height: 90 })
  assert.throws(() => resizePlacementAtWidth(stretched, Infinity))
  assert.throws(() => resizePlacementAtWidth(stretched, 0))
})

test("memo resizing changes only the thickness perpendicular to the attached edge", () => {
  const image = { x: -20, y: 10, width: 120, height: 100 }
  const cases = [
    ["top", { x: 90, y: -50 }],
    ["right", { x: 200, y: 90 }],
    ["bottom", { x: 90, y: 170 }],
    ["left", { x: -120, y: 90 }],
  ] as const

  for (const [side, point] of cases) {
    const size = memoSizeAtEdge(image, side, point)
    const expected = side === "left" || side === "right"
      ? { width: 100, height: image.height }
      : { width: image.width, height: 60 }
    assert.deepEqual(size, expected)
  }
})

test("memo attachment matches the image edge and preserves outward thickness", () => {
  for (const image of [{ x: -90, y: 12, width: 320, height: 240 }, { x: 82, y: -63, width: 640, height: 480 }]) {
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
