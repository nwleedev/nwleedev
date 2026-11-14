import assert from "node:assert/strict"
import { test } from "node:test"

import { cropEdge, initialCrop } from "../src/entities/project/model/crop.ts"

test("covering a stretched frame keeps the original aspect ratio and centers the source", () => {
  const original = { originalWidth: 400, originalHeight: 300 }

  assert.deepEqual(initialCrop({ x: 20, y: 30, width: 160, height: 90 }, original), {
    x: 0,
    y: 37.5,
    width: 400,
    height: 225,
  })
  assert.deepEqual(initialCrop({ x: -10, y: 12, width: 100, height: 150 }, original), {
    x: 100,
    y: 0,
    width: 200,
    height: 300,
  })
  assert.deepEqual(initialCrop({ x: 20, y: 30, width: 160, height: 120 }, original), {
    x: 0,
    y: 0,
    width: 400,
    height: 300,
  })
})

test("dragging each edge inward clips only the source pixels beside that edge", () => {
  const frame = { x: 20, y: 30, width: 160, height: 90 }
  const source = initialCrop(frame, { originalWidth: 400, originalHeight: 300 })
  const cases = [
    ["left", 20, { frame: { x: 40, y: 30, width: 140, height: 90 }, source: { x: 50, y: 37.5, width: 350, height: 225 } }],
    ["right", -20, { frame: { x: 20, y: 30, width: 140, height: 90 }, source: { x: 0, y: 37.5, width: 350, height: 225 } }],
    ["top", 15, { frame: { x: 20, y: 45, width: 160, height: 75 }, source: { x: 0, y: 75, width: 400, height: 187.5 } }],
    ["bottom", -15, { frame: { x: 20, y: 30, width: 160, height: 75 }, source: { x: 0, y: 37.5, width: 400, height: 187.5 } }],
  ] as const

  for (const [edge, delta, expected] of cases) {
    assert.deepEqual(cropEdge(frame, source, edge, delta), expected, edge)
  }
})

test("a later crop uses the remaining source pixels and preserves previously fixed edges", () => {
  const frame = { x: 20, y: 30, width: 160, height: 90 }
  const source = initialCrop(frame, { originalWidth: 400, originalHeight: 300 })
  const afterLeft = cropEdge(frame, source, "left", 20)
  const afterTop = cropEdge(afterLeft.frame, afterLeft.source, "top", 10)

  assert.deepEqual(cropEdge(afterTop.frame, afterTop.source, "right", -30), {
    frame: { x: 40, y: 40, width: 110, height: 80 },
    source: { x: 50, y: 62.5, width: 275, height: 200 },
  })
})

test("outward drags do not enlarge a cropped frame or reveal clipped pixels", () => {
  const frame = { x: 40, y: 45, width: 120, height: 70 }
  const source = { x: 50, y: 75, width: 300, height: 175 }
  const cases = [["left", -20], ["right", 20], ["top", -15], ["bottom", 15]] as const

  for (const [edge, delta] of cases) {
    assert.deepEqual(cropEdge(frame, source, edge, delta), { frame, source }, edge)
  }
})
