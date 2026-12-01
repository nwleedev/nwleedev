import assert from "node:assert/strict"
import { test } from "node:test"

import {
  queueGeometry,
  settleGeometry,
  visibleGeometry,
} from "../src/features/edit-project/model/pending-geometry.ts"

test("an earlier save finishing leaves the latest drag position visible", () => {
  const firstDrag = Symbol()
  const secondDrag = Symbol()
  const firstPosition = { x: 84, y: 59 }
  const latestPosition = { x: 96, y: 70 }
  const firstPending = queueGeometry([], firstDrag, firstPosition, 2)
  const bothPending = queueGeometry(firstPending, secondDrag, latestPosition, 2)
  const firstSaved = settleGeometry(bothPending, firstDrag, 3)

  assert.deepEqual(Object.assign({}, ...visibleGeometry(firstSaved, 2)), latestPosition)
  assert.deepEqual(visibleGeometry(firstSaved, 3), [latestPosition])
})

test("a failed or cancelled edit only removes its own preview", () => {
  const firstPosition = { x: 84, y: 59 }
  const cancelledResize = Symbol()
  const latestPosition = { x: 96, y: 70 }
  const moved = queueGeometry([], Symbol(), firstPosition, 2)
  const resized = queueGeometry(moved, cancelledResize, { x: 80, y: 55 }, 2)
  const movedAgain = queueGeometry(resized, Symbol(), latestPosition, 2)

  const remaining = settleGeometry(movedAgain, cancelledResize, false)

  assert.deepEqual(visibleGeometry(remaining, 2), [firstPosition, latestPosition])
})

test("a saved drag stays visible until its revision is loaded", () => {
  const drag = Symbol()
  const finalFrame = { x: 84, y: 59, width: 160, height: 120 }
  const pending = queueGeometry([], drag, finalFrame, 2)
  const saved = settleGeometry(pending, drag, 4)

  assert.deepEqual(visibleGeometry(pending, 2), [finalFrame])
  assert.deepEqual(visibleGeometry(saved, 3), [finalFrame])
  assert.deepEqual(visibleGeometry(saved, 4), [])
  assert.deepEqual(visibleGeometry(saved, 5), [])
})

test("loading the latest size excludes an earlier resize whose response is still pending", () => {
  const earlier = queueGeometry([], Symbol(), { width: 625, height: 625 }, 2)
  const restore = Symbol()
  const restored = queueGeometry(earlier, restore, { width: 500, height: 500 }, 2)
  const saved = settleGeometry(restored, restore, 4)

  assert.deepEqual(visibleGeometry(saved, 4), [])
})

test("a pending move preserves the previous resize while taking priority for position", () => {
  type FrameChange = Partial<{ x: number; y: number; width: number; height: number }>

  const loadedFrame = { x: 24, y: 24, width: 120, height: 90 }
  const resized = queueGeometry<FrameChange>([], Symbol(), { x: -16, width: 160 }, 2)
  const moved = queueGeometry(resized, Symbol(), { x: 84, y: 59 }, 2)
  const displayedFrame = Object.assign({ ...loadedFrame }, ...visibleGeometry(moved, 2))

  assert.deepEqual(displayedFrame, { x: 84, y: 59, width: 160, height: 90 })
})
