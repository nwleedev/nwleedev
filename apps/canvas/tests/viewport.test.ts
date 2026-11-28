import assert from "node:assert/strict"
import { test } from "node:test"

import { classifyPointerStart, fitViewport, shouldCancelGesture, zoomAt, zoomTo } from "../src/widgets/editor-canvas/model/viewport.ts"

test("zoom keeps the document point under the pointer fixed after the view moves", () => {
  const view = { x: 60, y: -30, scale: 2 }
  const pointer = { x: 180, y: 90 }
  const documentPoint = {
    x: (pointer.x - view.x) / view.scale,
    y: (pointer.y - view.y) / view.scale,
  }

  const zoomed = zoomAt(view, pointer, 3)

  assert.deepEqual(zoomed, { x: 0, y: -90, scale: 3 })
  assert.equal((pointer.x - zoomed.x) / zoomed.scale, documentPoint.x)
  assert.equal((pointer.y - zoomed.y) / zoomed.scale, documentPoint.y)
  assert.deepEqual(view, { x: 60, y: -30, scale: 2 })
})

test("zoom uses the requested absolute scale when zooming out around an off-center point", () => {
  const view = { x: 15, y: -20, scale: 0.5 }
  const pointer = { x: -85, y: 30 }

  const zoomed = zoomAt(view, pointer, 0.25)

  assert.deepEqual(zoomed, { x: -35, y: 5, scale: 0.25 })
  assert.equal((pointer.x - zoomed.x) / zoomed.scale, -200)
  assert.equal((pointer.y - zoomed.y) / zoomed.scale, 100)
})

test("absolute zoom clamps below the interactive minimum and keeps the anchor fixed", () => {
  const view = { x: 15, y: -20, scale: 0.5 }
  const anchor = { x: -85, y: 30 }

  const zoomed = zoomTo(view, anchor, 0.001)

  assert.deepEqual(zoomed, { x: -83, y: 29, scale: 0.01 })
  assert.equal((anchor.x - zoomed.x) / zoomed.scale, -200)
  assert.equal((anchor.y - zoomed.y) / zoomed.scale, 100)
  assert.deepEqual(view, { x: 15, y: -20, scale: 0.5 })
})

test("absolute zoom clamps above the interactive maximum and keeps the anchor fixed", () => {
  const view = { x: 60, y: -30, scale: 2 }
  const anchor = { x: 180, y: 90 }

  const zoomed = zoomTo(view, anchor, 32)

  assert.deepEqual(zoomed, { x: -780, y: -870, scale: 16 })
  assert.equal((anchor.x - zoomed.x) / zoomed.scale, 60)
  assert.equal((anchor.y - zoomed.y) / zoomed.scale, 60)
})

test("absolute zoom applies an in-range scale around the supplied anchor", () => {
  const view = { x: 60, y: -30, scale: 2 }
  const anchor = { x: 180, y: 90 }

  const zoomed = zoomTo(view, anchor, 1.5)

  assert.deepEqual(zoomed, { x: 90, y: 0, scale: 1.5 })
  assert.equal((anchor.x - zoomed.x) / zoomed.scale, 60)
  assert.equal((anchor.y - zoomed.y) / zoomed.scale, 60)
})

test("fitting a wide composition below the open inspector preserves its full scale", () => {
  const area = { x: 0, y: 0, width: 400, height: 600 }
  const panel = { x: 260, y: 0, width: 120, height: 400 }
  const content = { x: -23, y: 45, width: 330, height: 40 }
  const fitted = fitViewport(content, area, panel)

  assert.equal(fitted.scale, 1)
  assert.equal(fitted.x + content.x, (area.width - content.width) / 2)
  assert.ok(fitted.y + content.y >= panel.y + panel.height)
  assert.ok(fitted.y + content.y + content.height <= area.height)
})

test("fitting keeps a small composition centered when the inspector is clear of it", () => {
  const area = { x: 0, y: 60, width: 900, height: 600 }
  const panel = { x: 650, y: 75, width: 220, height: 540 }
  const content = { x: -30, y: 70, width: 200, height: 160 }
  const fitted = fitViewport(content, area, panel)

  assert.equal(fitted.scale, 1)
  assert.equal(fitted.x + content.x, (area.width - content.width) / 2)
  assert.equal(fitted.y + content.y, area.y + (area.height - content.height) / 2)
})

test("a mouse press on an image selects it and starts a move", () => {
  const hit = { kind: "asset", id: "image-b" } as const

  assert.deepEqual(classifyPointerStart({ hit, selected: "image-a", touch: false, handMode: false }), {
    action: "move",
    select: hit.id,
  })
})

test("a touch drag moves only the selected image and leaves selection to a tap", () => {
  const hit = { kind: "asset", id: "image-b" } as const

  assert.deepEqual(classifyPointerStart({ hit, selected: hit.id, touch: true, handMode: false }), { action: "move" })
  assert.deepEqual(classifyPointerStart({ hit, selected: "image-a", touch: true, handMode: false }), { action: "pan" })
  assert.deepEqual(classifyPointerStart({ hit, touch: true, handMode: false }), { action: "pan" })
})

test("a mouse or touch press on a resize handle selects its image and starts resizing", () => {
  const hit = { kind: "resize", id: "image-b" } as const
  const expected = { action: "resize", select: hit.id }

  assert.deepEqual(classifyPointerStart({ hit, selected: "image-a", touch: false, handMode: false }), expected)
  assert.deepEqual(classifyPointerStart({ hit, selected: "image-a", touch: true, handMode: false }), expected)
})

test("a drag from the empty work surface pans without changing selection", () => {
  assert.deepEqual(classifyPointerStart({ selected: "image-a", touch: false, handMode: false }), { action: "pan" })
  assert.deepEqual(classifyPointerStart({ selected: "image-a", touch: true, handMode: false }), { action: "pan" })
  assert.deepEqual(classifyPointerStart({ touch: true, handMode: false }), { action: "pan" })
})

test("the hand tool pans from an image or resize handle without changing selection", () => {
  const image = { kind: "asset", id: "image-a" } as const
  const handle = { kind: "resize", id: "image-a" } as const

  assert.deepEqual(classifyPointerStart({ hit: image, selected: image.id, touch: true, handMode: true }), { action: "pan" })
  assert.deepEqual(classifyPointerStart({ hit: handle, selected: handle.id, touch: false, handMode: true }), { action: "pan" })
})

test("a second contact cancels the edit when it is pressed", () => {
  assert.equal(shouldCancelGesture("down", 1), false)
  assert.equal(shouldCancelGesture("down", 2), true)
})

test("pointer cancellation interrupts the edit while normal release can finish it", () => {
  assert.equal(shouldCancelGesture("cancel", 0), true)
  assert.equal(shouldCancelGesture("up", 0), false)
})
