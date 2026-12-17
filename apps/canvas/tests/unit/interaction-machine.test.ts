import assert from "node:assert/strict"
import { test } from "vitest"

import type { PlacementGeometry, ProjectDocument, Rect } from "@/entities/project"
import {
  createInteractionMachine,
  desktopDragSlop,
  touchDragSlop,
  touchLongPressMs,
  type PointerInput,
} from "@/widgets/editor-canvas/model/interaction-machine"
import type { SceneCommitDiff, ScenePreview } from "@/widgets/editor-canvas/model/scene-snapshot"
import { emptySelection, selectSingle, type SelectionState } from "@/widgets/editor-canvas/model/selection"
import type { Point } from "@/widgets/editor-canvas/model/viewport"

type ScheduledTimer = {
  id: number
  runAt: number
  fn: () => void
}

function createFakeClock() {
  let now = 0
  let nextId = 1
  const timers = new Map<number, ScheduledTimer>()

  return {
    scheduleTimeout(fn: () => void, ms: number): number {
      const id = nextId
      nextId += 1
      timers.set(id, { id, runAt: now + ms, fn })
      return id
    },
    cancelTimeout(id: number): void {
      timers.delete(id)
    },
    advance(ms: number): void {
      now += ms
      const ready = Array.from(timers.values())
        .filter((entry) => entry.runAt <= now)
        .sort((left, right) => left.runAt - right.runAt)
      for (const entry of ready) {
        if (!timers.has(entry.id)) continue
        timers.delete(entry.id)
        entry.fn()
      }
    },
    pendingCount(): number {
      return timers.size
    },
  }
}

function createTestDocument(): ProjectDocument {
  return {
    project: {
      id: "project-1",
      title: "Canvas Test",
      updatedAt: 1,
      revision: 1,
    },
    assets: [
      {
        id: "asset-1",
        projectId: "project-1",
        mimeType: "image/png",
        originalWidth: 400,
        originalHeight: 200,
        original: new Blob(),
      },
      {
        id: "asset-2",
        projectId: "project-1",
        mimeType: "image/png",
        originalWidth: 300,
        originalHeight: 300,
        original: new Blob(),
      },
    ],
    placements: [
      {
        id: "p1",
        projectId: "project-1",
        assetId: "asset-1",
        x: 100,
        y: 100,
        width: 200,
        height: 100,
        zIndex: 0,
        quality: 100,
      },
      {
        id: "p2",
        projectId: "project-1",
        assetId: "asset-2",
        x: 400,
        y: 100,
        width: 150,
        height: 150,
        zIndex: 1,
        quality: 100,
      },
    ],
    groups: [],
    memos: [
      {
        id: "m1",
        projectId: "project-1",
        x: 100,
        y: 300,
        width: 220,
        height: 160,
        zIndex: 2,
      },
    ],
    memoUpdates: [],
  }
}

function createHarness(options?: {
  initialSelection?: SelectionState
  cropMode?: boolean
  handMode?: boolean
  gesturesEnabled?: boolean
}) {
  const clock = createFakeClock()
  const document = createTestDocument()
  let selection: SelectionState = options?.initialSelection ?? emptySelection
  let cropMode = options?.cropMode ?? false
  let handMode = options?.handMode ?? false
  const gesturesEnabled = options?.gesturesEnabled ?? true

  let lastPreview: ScenePreview | undefined
  let previewChanges = 0
  let lastMarquee: Rect | undefined
  let cancelRestoreCount = 0
  const moveCommits: SceneCommitDiff[] = []
  const resizeCommits: SceneCommitDiff[] = []
  const cropCommits: { placementId: string; change: PlacementGeometry }[] = []
  const pans: Point[] = []
  const pinches: { center: Point; factor: number; panDx: number; panDy: number }[] = []
  const selectionChanges: SelectionState[] = []

  const machine = createInteractionMachine({
    getDocument: () => document,
    getSelection: () => selection,
    isHandMode: () => handMode,
    isCropMode: () => cropMode,
    isGesturesEnabled: () => gesturesEnabled,
    onSelectionChange: (next) => {
      selection = next
      selectionChanges.push(next)
    },
    onMarqueeChange: (rect) => {
      lastMarquee = rect
    },
    onPreviewChange: (preview) => {
      lastPreview = preview
      previewChanges += 1
    },
    onCommitMove: (diff) => {
      moveCommits.push(diff)
    },
    onCommitResize: (diff) => {
      resizeCommits.push(diff)
    },
    onCommitCrop: (placementId, change) => {
      cropCommits.push({ placementId, change })
    },
    onCameraPan: (dx, dy) => {
      pans.push({ x: dx, y: dy })
    },
    onCameraPinch: (center, factor, panDx, panDy) => {
      pinches.push({ center, factor, panDx, panDy })
    },
    onCancelRestore: () => {
      cancelRestoreCount += 1
    },
    scheduleTimeout: clock.scheduleTimeout,
    cancelTimeout: clock.cancelTimeout,
  })

  return {
    clock,
    machine,
    getSelection: () => selection,
    setCropMode: (next: boolean) => {
      cropMode = next
    },
    setHandMode: (next: boolean) => {
      handMode = next
    },
    getLastPreview: () => lastPreview,
    getPreviewChanges: () => previewChanges,
    getLastMarquee: () => lastMarquee,
    getCancelRestoreCount: () => cancelRestoreCount,
    moveCommits,
    resizeCommits,
    cropCommits,
    pans,
    pinches,
    selectionChanges,
  }
}

function pointer(overrides: Partial<PointerInput> & Pick<PointerInput, "screen">): PointerInput {
  return {
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    world: overrides.screen,
    metaKey: false,
    shiftKey: false,
    ...overrides,
  }
}

test("pointercancel during moving restores snapshot, clears preview, returns to idle, and skips commits", () => {
  const harness = createHarness({ initialSelection: selectSingle("p1") })

  harness.machine.pointerDown(
    pointer({ screen: { x: 120, y: 120 }, hit: { kind: "placement", id: "p1" } }),
  )
  harness.machine.pointerMove(pointer({ screen: { x: 160, y: 150 } }))

  assert.equal(harness.machine.getState().kind, "moving")
  assert.ok(harness.getLastPreview() !== undefined)

  harness.machine.pointerCancel(1)

  assert.equal(harness.machine.getState().kind, "idle")
  assert.equal(harness.getLastPreview(), undefined)
  assert.equal(harness.getCancelRestoreCount(), 1)
  assert.equal(harness.moveCommits.length, 0)
  assert.equal(harness.resizeCommits.length, 0)
  assert.equal(harness.cropCommits.length, 0)
})

test("cancelAll during resizing restores snapshot, clears preview, returns to idle, and skips commits", () => {
  const harness = createHarness({ initialSelection: selectSingle("p1") })

  harness.machine.pointerDown(
    pointer({
      screen: { x: 300, y: 200 },
      hit: { kind: "handle", targetKind: "placement", id: "p1", handle: "se" },
    }),
  )
  harness.machine.pointerMove(pointer({ screen: { x: 340, y: 220 } }))

  assert.equal(harness.machine.getState().kind, "resizing")
  assert.ok(harness.getLastPreview() !== undefined)

  harness.machine.cancelAll()

  assert.equal(harness.machine.getState().kind, "idle")
  assert.equal(harness.getLastPreview(), undefined)
  assert.equal(harness.getCancelRestoreCount(), 1)
  assert.equal(harness.moveCommits.length, 0)
  assert.equal(harness.resizeCommits.length, 0)
  assert.equal(harness.cropCommits.length, 0)
})

test("two-finger pinch interrupt during cropping restores snapshot, clears preview, enters pinching, and skips commits", () => {
  const harness = createHarness({ initialSelection: selectSingle("p1"), cropMode: true })

  harness.machine.pointerDown(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 300, y: 150 },
      hit: { kind: "handle", targetKind: "placement", id: "p1", handle: "e" },
    }),
  )
  harness.machine.pointerMove(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 260, y: 150 },
    }),
  )

  assert.equal(harness.machine.getState().kind, "cropping")
  assert.ok(harness.getLastPreview() !== undefined)

  harness.machine.pointerDown(
    pointer({
      pointerId: 2,
      pointerType: "touch",
      screen: { x: 100, y: 150 },
    }),
  )

  assert.equal(harness.machine.getState().kind, "pinching")
  assert.equal(harness.getLastPreview(), undefined)
  assert.equal(harness.getCancelRestoreCount(), 1)
  assert.equal(harness.moveCommits.length, 0)
  assert.equal(harness.resizeCommits.length, 0)
  assert.equal(harness.cropCommits.length, 0)
})

test("mobile touch drag past slop before 450ms cancels timer and pans unselected target or moves selected target", () => {
  const unselectedHarness = createHarness()

  unselectedHarness.machine.pointerDown(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150, y: 150 },
      hit: { kind: "placement", id: "p1" },
    }),
  )
  assert.equal(unselectedHarness.clock.pendingCount(), 1)

  unselectedHarness.machine.pointerMove(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150 + touchDragSlop + 2, y: 150 },
    }),
  )

  assert.equal(unselectedHarness.machine.getState().kind, "panning")
  assert.equal(unselectedHarness.clock.pendingCount(), 0)
  assert.equal(unselectedHarness.pans.length, 1)

  unselectedHarness.clock.advance(touchLongPressMs)
  assert.equal(unselectedHarness.getSelection().touchMultiSelect, false)
  assert.equal(unselectedHarness.getSelection().ids.size, 0)

  const selectedHarness = createHarness({ initialSelection: selectSingle("p1") })

  selectedHarness.machine.pointerDown(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150, y: 150 },
      hit: { kind: "placement", id: "p1" },
    }),
  )
  assert.equal(selectedHarness.clock.pendingCount(), 1)

  selectedHarness.machine.pointerMove(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150 + touchDragSlop + 4, y: 160 },
    }),
  )

  assert.equal(selectedHarness.machine.getState().kind, "moving")
  assert.equal(selectedHarness.clock.pendingCount(), 0)
  assert.ok(selectedHarness.getLastPreview() !== undefined)

  selectedHarness.clock.advance(touchLongPressMs)
  assert.equal(selectedHarness.getSelection().touchMultiSelect, false)

  selectedHarness.machine.pointerUp(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150 + touchDragSlop + 4, y: 160 },
    }),
  )
  assert.equal(selectedHarness.machine.getState().kind, "idle")
  assert.equal(selectedHarness.moveCommits.length, 1)
})

test("mobile 450ms long-press enables touchMultiSelect, selects target, and blocks immediate deselection on pointerup", () => {
  const harness = createHarness()

  harness.machine.pointerDown(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150, y: 150 },
      hit: { kind: "placement", id: "p1" },
    }),
  )

  harness.clock.advance(touchLongPressMs - 1)
  assert.equal(harness.getSelection().touchMultiSelect, false)
  assert.equal(harness.getSelection().ids.size, 0)

  harness.clock.advance(1)
  assert.equal(harness.getSelection().touchMultiSelect, true)
  assert.deepEqual([...harness.getSelection().ids], ["p1"])

  harness.machine.pointerUp(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150, y: 150 },
    }),
  )

  assert.equal(harness.machine.getState().kind, "idle")
  assert.equal(harness.getSelection().touchMultiSelect, true)
  assert.deepEqual([...harness.getSelection().ids], ["p1"])
})

test("pinch stays locked until all fingers lift and suppresses residual single-finger pan, move, and selection", () => {
  const harness = createHarness({ initialSelection: selectSingle("p1") })

  harness.machine.pointerDown(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 100, y: 100 },
      hit: { kind: "placement", id: "p1" },
    }),
  )
  harness.machine.pointerDown(
    pointer({
      pointerId: 2,
      pointerType: "touch",
      screen: { x: 200, y: 100 },
    }),
  )

  assert.equal(harness.machine.getState().kind, "pinching")

  harness.machine.pointerMove(
    pointer({
      pointerId: 2,
      pointerType: "touch",
      screen: { x: 300, y: 100 },
    }),
  )
  assert.equal(harness.pinches.length, 1)

  harness.machine.pointerUp(
    pointer({
      pointerId: 2,
      pointerType: "touch",
      screen: { x: 300, y: 100 },
    }),
  )
  assert.equal(harness.machine.getState().kind, "pinching")

  harness.machine.pointerMove(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 160, y: 140 },
    }),
  )
  assert.equal(harness.machine.getState().kind, "pinching")
  assert.equal(harness.pans.length, 0)
  assert.equal(harness.pinches.length, 1)
  assert.equal(harness.getPreviewChanges(), 0)
  assert.equal(harness.selectionChanges.length, 0)

  harness.machine.pointerUp(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 160, y: 140 },
    }),
  )
  assert.equal(harness.machine.getState().kind, "idle")
  assert.equal(harness.pans.length, 0)
  assert.equal(harness.moveCommits.length, 0)
  assert.equal(harness.selectionChanges.length, 0)
})

test("lostPointerCapture after normal pointerup is ignored while unexpected lostPointerCapture cancels and restores", () => {
  const normalHarness = createHarness({ initialSelection: selectSingle("p1") })

  normalHarness.machine.pointerDown(
    pointer({ screen: { x: 120, y: 120 }, hit: { kind: "placement", id: "p1" } }),
  )
  normalHarness.machine.pointerMove(pointer({ screen: { x: 145, y: 135 } }))
  normalHarness.machine.pointerUp(pointer({ screen: { x: 145, y: 135 } }))
  normalHarness.machine.lostPointerCapture(1)

  assert.equal(normalHarness.machine.getState().kind, "idle")
  assert.equal(normalHarness.getCancelRestoreCount(), 0)
  assert.equal(normalHarness.moveCommits.length, 1)

  const interruptedHarness = createHarness({ initialSelection: selectSingle("p1") })

  interruptedHarness.machine.pointerDown(
    pointer({ screen: { x: 120, y: 120 }, hit: { kind: "placement", id: "p1" } }),
  )
  interruptedHarness.machine.pointerMove(pointer({ screen: { x: 160, y: 145 } }))
  assert.equal(interruptedHarness.machine.getState().kind, "moving")

  interruptedHarness.machine.lostPointerCapture(1)

  assert.equal(interruptedHarness.machine.getState().kind, "idle")
  assert.equal(interruptedHarness.getLastPreview(), undefined)
  assert.equal(interruptedHarness.getCancelRestoreCount(), 1)
  assert.equal(interruptedHarness.moveCommits.length, 0)
})

test("desktop Cmd+Click toggles selection without moving and Cmd+Drag moves the toggled selection", () => {
  const clickHarness = createHarness({ initialSelection: selectSingle("p1") })

  clickHarness.machine.pointerDown(
    pointer({
      screen: { x: 420, y: 120 },
      metaKey: true,
      hit: { kind: "placement", id: "p2" },
    }),
  )
  clickHarness.machine.pointerMove(
    pointer({
      screen: { x: 420 + desktopDragSlop - 1, y: 120 },
      metaKey: true,
    }),
  )
  assert.equal(clickHarness.machine.getState().kind, "pointing")

  clickHarness.machine.pointerUp(
    pointer({
      screen: { x: 420 + desktopDragSlop - 1, y: 120 },
      metaKey: true,
    }),
  )
  assert.equal(clickHarness.machine.getState().kind, "idle")
  assert.deepEqual([...clickHarness.getSelection().ids], ["p1", "p2"])
  assert.equal(clickHarness.moveCommits.length, 0)

  const dragHarness = createHarness({ initialSelection: selectSingle("p1") })

  dragHarness.machine.pointerDown(
    pointer({
      screen: { x: 420, y: 120 },
      metaKey: true,
      hit: { kind: "placement", id: "p2" },
    }),
  )
  dragHarness.machine.pointerMove(
    pointer({
      screen: { x: 420 + desktopDragSlop + 15, y: 140 },
      metaKey: true,
    }),
  )

  assert.equal(dragHarness.machine.getState().kind, "moving")
  assert.deepEqual([...dragHarness.getSelection().ids], ["p1", "p2"])

  dragHarness.machine.pointerUp(
    pointer({
      screen: { x: 420 + desktopDragSlop + 15, y: 140 },
      metaKey: true,
    }),
  )

  assert.equal(dragHarness.machine.getState().kind, "idle")
  assert.equal(dragHarness.moveCommits.length, 1)
  const movedIds = dragHarness.moveCommits[0].placementUpdates.map((entry) => entry.id).sort()
  assert.deepEqual(movedIds, ["p1", "p2"])
})
