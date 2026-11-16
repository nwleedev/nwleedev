import assert from "node:assert/strict"
import { test } from "node:test"

import { resizeSelection, selectionInBounds } from "../src/features/export-image/model/resize-selection.ts"
import { exportBounds, fitsOutput } from "../src/shared/export/index.ts"

test("the initial export includes 32 pixels around the content", () => {
  const source = exportBounds([{ x: 40, y: 60, width: 200, height: 100 }], 32)
  assert.ok(source)

  assert.deepEqual(selectionInBounds(undefined, source), {
    x: 8,
    y: 28,
    width: 264,
    height: 164,
  })
})

test("edge and corner handles change the exported rectangle", () => {
  const source = exportBounds([{ x: 40, y: 60, width: 200, height: 100 }], 32)
  assert.ok(source)

  const leftEdge = resizeSelection(selectionInBounds(undefined, source), source, [-1, 0], 20, 0)
  assert.deepEqual(leftEdge, { x: 28, y: 28, width: 244, height: 164 })

  const bottomRightCorner = resizeSelection(leftEdge, source, [1, 1], -12, -24)
  assert.deepEqual(bottomRightCorner, { x: 28, y: 28, width: 232, height: 140 })

  assert.deepEqual(selectionInBounds(undefined, source), source)
})

test("resizing an oversized export allows output until the range is reset", () => {
  const source = exportBounds([{ x: 0, y: 0, width: 12_250, height: 1_000 }], 32)
  assert.ok(source)

  const initial = selectionInBounds(undefined, source)
  assert.equal(fitsOutput(initial), false)

  const resized = resizeSelection(initial, source, [1, 0], -100, 0)
  assert.equal(fitsOutput(resized), true)
  assert.deepEqual(resized, { x: -32, y: -32, width: 12_214, height: 1_064 })

  const reset = selectionInBounds(undefined, source)
  assert.deepEqual(reset, initial)
  assert.equal(fitsOutput(reset), false)
})
