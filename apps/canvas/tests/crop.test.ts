import assert from "node:assert/strict"
import { test } from "node:test"

import { cropCorner, cropEdge, cropToDimension, initialCrop } from "../src/entities/project/model/crop.ts"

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

test("dimension input crops the right and bottom of a stretched frame without moving its upper-left corner", () => {
  const frame = { x: 20, y: 30, width: 160, height: 90 }
  const source = initialCrop(frame, { originalWidth: 400, originalHeight: 300 })
  const fromWidth = cropToDimension(frame, source, "width", 120)
  const fromHeight = cropToDimension(fromWidth.frame, fromWidth.source, "height", 60)

  assert.deepEqual(fromWidth, {
    frame: { x: 20, y: 30, width: 120, height: 90 },
    source: { x: 0, y: 37.5, width: 300, height: 225 },
  })
  assert.deepEqual(fromHeight, {
    frame: { x: 20, y: 30, width: 120, height: 60 },
    source: { x: 0, y: 37.5, width: 300, height: 150 },
  })
  assert.deepEqual(cropToDimension(fromHeight.frame, fromHeight.source, "width", 200), fromHeight)
  assert.deepEqual(cropToDimension(fromHeight.frame, fromHeight.source, "height", 60), fromHeight)
  assert.deepEqual(cropToDimension(frame, source, "width", 0).frame.width, 1)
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

test("dragging each corner inward keeps the opposite corner fixed in the frame and source", () => {
  const frame = { x: 20, y: 30, width: 160, height: 120 }
  const source = initialCrop(frame, { originalWidth: 400, originalHeight: 300 })
  const cases = [
    { horizontal: "left", vertical: "top", delta: { x: 30, y: 20 }, frameOrigin: { x: 50, y: 50 }, sourceOrigin: { x: 75, y: 50 } },
    { horizontal: "right", vertical: "top", delta: { x: -30, y: 20 }, frameOrigin: { x: 20, y: 50 }, sourceOrigin: { x: 0, y: 50 } },
    { horizontal: "left", vertical: "bottom", delta: { x: 30, y: -20 }, frameOrigin: { x: 50, y: 30 }, sourceOrigin: { x: 75, y: 0 } },
    { horizontal: "right", vertical: "bottom", delta: { x: -30, y: -20 }, frameOrigin: { x: 20, y: 30 }, sourceOrigin: { x: 0, y: 0 } },
  ] as const

  for (const { horizontal, vertical, delta, frameOrigin, sourceOrigin } of cases) {
    assert.deepEqual(cropCorner(frame, source, horizontal, vertical, delta), {
      frame: { ...frameOrigin, width: 130, height: 100 },
      source: { ...sourceOrigin, width: 325, height: 250 },
    }, `${horizontal} ${vertical}`)
  }
})

test("a corner drag clips only the axis that moves inward", () => {
  const frame = { x: 40, y: 50, width: 140, height: 100 }
  const source = { x: 50, y: 50, width: 350, height: 250 }

  assert.deepEqual(cropCorner(frame, source, "right", "bottom", { x: -28, y: 20 }), {
    frame: { ...frame, width: 112 },
    source: { ...source, width: 280 },
  })
  assert.deepEqual(cropCorner(frame, source, "right", "bottom", { x: 28, y: -20 }), {
    frame: { ...frame, height: 80 },
    source: { ...source, height: 200 },
  })
})

test("an outward corner drag preserves the clipped source for the next crop", () => {
  const frame = { x: 20, y: 30, width: 160, height: 120 }
  const source = initialCrop(frame, { originalWidth: 400, originalHeight: 300 })
  const firstCrop = cropCorner(frame, source, "left", "top", { x: 20, y: 20 })
  const outwardDrag = cropCorner(firstCrop.frame, firstCrop.source, "left", "top", { x: -10, y: -10 })

  assert.deepEqual(outwardDrag, firstCrop)
  assert.deepEqual(cropCorner(outwardDrag.frame, outwardDrag.source, "right", "bottom", { x: -28, y: -20 }), {
    frame: { x: 40, y: 50, width: 112, height: 80 },
    source: { x: 50, y: 50, width: 280, height: 200 },
  })
})
