import assert from "node:assert/strict"
import { test } from "node:test"

import { attachedMemoRect, imageSizeAtWidth } from "../src/entities/project/model/geometry.ts"
import { memoSizeAtCorner } from "../src/pages/editor/model/memo-resize.ts"

test("resizing preserves the original ratio and caps enlargement at the original size", () => {
  for (const [originalWidth, originalHeight] of [[640, 480], [300, 600]]) {
    const original = { originalWidth, originalHeight }
    assert.deepEqual(imageSizeAtWidth(original, originalWidth / 2), {
      width: originalWidth / 2,
      height: originalHeight / 2,
    })
    assert.deepEqual(imageSizeAtWidth(original, originalWidth * 2), {
      width: originalWidth,
      height: originalHeight,
    })
    assert.throws(() => imageSizeAtWidth(original, Infinity))
    assert.throws(() => imageSizeAtWidth(original, 0))
  }
})

test("memo resizing changes only the thickness perpendicular to the attached edge", () => {
  const image = { x: -20, y: 10, width: 120, height: 100 }
  const cases = [
    ["top", { x: 90, y: -50 }],
    ["right", { x: 200, y: 90 }],
    ["bottom", { x: 90, y: 170 }],
    ["left", { x: -120, y: 90 }],
  ]

  for (const [side, point] of cases) {
    const size = memoSizeAtCorner(image, side, point)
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
