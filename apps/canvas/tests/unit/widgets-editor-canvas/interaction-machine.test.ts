import assert from "node:assert/strict"
import { test } from "vitest"

import type { PlacementGeometry, ProjectDocument } from "@/entities/project"
import {
  createInteractionMachine,
  desktopDragSlop,
  emptySelection,
  handleCanvasStageKeyDown,
  isMacPlatform,
  selectSingle,
  touchDragSlop,
  touchLongPressMs,
  type Point,
  type PointerInput,
  type SceneCommitDiff,
  type ScenePreview,
  type SelectionState,
  type StageKeyEvent,
} from "@/widgets/editor-canvas"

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
  const cropMode = options?.cropMode ?? false
  const handMode = options?.handMode ?? false
  const gesturesEnabled = options?.gesturesEnabled ?? true

  let lastPreview: ScenePreview | undefined
  let previewChanges = 0
  let cancelRestoreCount = 0
  const moveCommits: SceneCommitDiff[] = []
  const resizeCommits: SceneCommitDiff[] = []
  const cropCommits: { placementId: string; change: PlacementGeometry }[] = []
  const pans: Point[] = []
  const pinches: { center: Point; factor: number; panDx: number; panDy: number }[] = []
  const selectionChanges: SelectionState[] = []
  const events: string[] = []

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
    onMarqueeChange: () => {},
    onPreviewChange: (preview) => {
      lastPreview = preview
      previewChanges += 1
      if (preview === undefined) {
        events.push("clearPreview")
      }
    },
    onCommitMove: (diff) => {
      moveCommits.push(diff)
      events.push("commitMove")
    },
    onCommitResize: (diff) => {
      resizeCommits.push(diff)
      events.push("commitResize")
    },
    onCommitCrop: (placementId, change) => {
      cropCommits.push({ placementId, change })
      events.push("commitCrop")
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
    getLastPreview: () => lastPreview,
    getPreviewChanges: () => previewChanges,
    getCancelRestoreCount: () => cancelRestoreCount,
    moveCommits,
    resizeCommits,
    cropCommits,
    pans,
    pinches,
    selectionChanges,
    events,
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

  assert.ok(harness.getLastPreview() !== undefined)

  harness.machine.pointerCancel(1)

  assert.equal(harness.getLastPreview(), undefined)
  assert.equal(harness.getCancelRestoreCount(), 1)
  assert.equal(harness.moveCommits.length, 0)
  assert.equal(harness.resizeCommits.length, 0)
  assert.equal(harness.cropCommits.length, 0)

  harness.machine.pointerMove(pointer({ screen: { x: 200, y: 190 } }))
  harness.machine.pointerUp(pointer({ screen: { x: 200, y: 190 } }))

  assert.equal(harness.getLastPreview(), undefined)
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

  assert.ok(harness.getLastPreview() !== undefined)

  harness.machine.cancelAll()

  assert.equal(harness.getLastPreview(), undefined)
  assert.equal(harness.getCancelRestoreCount(), 1)
  assert.equal(harness.moveCommits.length, 0)
  assert.equal(harness.resizeCommits.length, 0)
  assert.equal(harness.cropCommits.length, 0)

  harness.machine.pointerMove(pointer({ screen: { x: 380, y: 250 } }))
  harness.machine.pointerUp(pointer({ screen: { x: 380, y: 250 } }))

  assert.equal(harness.getLastPreview(), undefined)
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

  assert.ok(harness.getLastPreview() !== undefined)

  harness.machine.pointerDown(
    pointer({
      pointerId: 2,
      pointerType: "touch",
      screen: { x: 100, y: 150 },
    }),
  )

  assert.equal(harness.getLastPreview(), undefined)
  assert.equal(harness.getCancelRestoreCount(), 1)
  assert.equal(harness.moveCommits.length, 0)
  assert.equal(harness.resizeCommits.length, 0)
  assert.equal(harness.cropCommits.length, 0)

  harness.machine.pointerMove(
    pointer({
      pointerId: 2,
      pointerType: "touch",
      screen: { x: 60, y: 150 },
    }),
  )

  assert.equal(harness.pinches.length, 1)
  assert.equal(harness.getLastPreview(), undefined)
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
  unselectedHarness.machine.pointerMove(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150 + touchDragSlop + 2, y: 150 },
    }),
  )

  assert.equal(unselectedHarness.pans.length, 1)
  assert.equal(unselectedHarness.getLastPreview(), undefined)

  unselectedHarness.clock.advance(touchLongPressMs)
  assert.equal(unselectedHarness.getSelection().touchMultiSelect, false)
  assert.equal(unselectedHarness.getSelection().ids.size, 0)
  assert.equal(unselectedHarness.selectionChanges.length, 0)

  const selectedHarness = createHarness({ initialSelection: selectSingle("p1") })

  selectedHarness.machine.pointerDown(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150, y: 150 },
      hit: { kind: "placement", id: "p1" },
    }),
  )
  selectedHarness.machine.pointerMove(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150 + touchDragSlop + 4, y: 160 },
    }),
  )

  assert.ok(selectedHarness.getLastPreview() !== undefined)
  assert.equal(selectedHarness.pans.length, 0)

  selectedHarness.clock.advance(touchLongPressMs)
  assert.equal(selectedHarness.getSelection().touchMultiSelect, false)
  assert.equal(selectedHarness.selectionChanges.length, 0)

  selectedHarness.machine.pointerUp(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 150 + touchDragSlop + 4, y: 160 },
    }),
  )
  assert.equal(selectedHarness.getLastPreview(), undefined)
  assert.equal(selectedHarness.moveCommits.length, 1)

  selectedHarness.machine.pointerMove(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 220, y: 200 },
    }),
  )
  selectedHarness.machine.pointerUp(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 220, y: 200 },
    }),
  )
  assert.equal(selectedHarness.getLastPreview(), undefined)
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

  assert.equal(harness.getSelection().touchMultiSelect, true)
  assert.deepEqual([...harness.getSelection().ids], ["p1"])

  harness.machine.pointerMove(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 200, y: 200 },
    }),
  )
  harness.machine.pointerUp(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 200, y: 200 },
    }),
  )

  assert.equal(harness.selectionChanges.length, 1)
  assert.equal(harness.getLastPreview(), undefined)
  assert.equal(harness.moveCommits.length, 0)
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

  harness.machine.pointerMove(
    pointer({
      pointerId: 1,
      pointerType: "touch",
      screen: { x: 160, y: 140 },
    }),
  )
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
  assert.equal(harness.pans.length, 0)
  assert.equal(harness.moveCommits.length, 0)
  assert.equal(harness.selectionChanges.length, 0)

  harness.machine.pointerDown(
    pointer({
      pointerId: 3,
      pointerType: "touch",
      screen: { x: 150, y: 150 },
      hit: { kind: "placement", id: "p1" },
    }),
  )
  harness.machine.pointerMove(
    pointer({
      pointerId: 3,
      pointerType: "touch",
      screen: { x: 150 + touchDragSlop + 5, y: 150 },
    }),
  )
  assert.ok(harness.getLastPreview() !== undefined)
})

test("lostPointerCapture after normal pointerup is ignored while unexpected lostPointerCapture cancels and restores", () => {
  const normalHarness = createHarness({ initialSelection: selectSingle("p1") })

  normalHarness.machine.pointerDown(
    pointer({ screen: { x: 120, y: 120 }, hit: { kind: "placement", id: "p1" } }),
  )
  normalHarness.machine.pointerMove(pointer({ screen: { x: 145, y: 135 } }))
  normalHarness.machine.pointerUp(pointer({ screen: { x: 145, y: 135 } }))
  normalHarness.machine.lostPointerCapture(1)

  assert.equal(normalHarness.getLastPreview(), undefined)
  assert.equal(normalHarness.getCancelRestoreCount(), 0)
  assert.equal(normalHarness.moveCommits.length, 1)

  const interruptedHarness = createHarness({ initialSelection: selectSingle("p1") })

  interruptedHarness.machine.pointerDown(
    pointer({ screen: { x: 120, y: 120 }, hit: { kind: "placement", id: "p1" } }),
  )
  interruptedHarness.machine.pointerMove(pointer({ screen: { x: 160, y: 145 } }))
  assert.ok(interruptedHarness.getLastPreview() !== undefined)

  interruptedHarness.machine.lostPointerCapture(1)

  assert.equal(interruptedHarness.getLastPreview(), undefined)
  assert.equal(interruptedHarness.getCancelRestoreCount(), 1)
  assert.equal(interruptedHarness.moveCommits.length, 0)

  interruptedHarness.machine.pointerMove(pointer({ screen: { x: 200, y: 185 } }))
  interruptedHarness.machine.pointerUp(pointer({ screen: { x: 200, y: 185 } }))

  assert.equal(interruptedHarness.getLastPreview(), undefined)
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
  assert.equal(clickHarness.getLastPreview(), undefined)
  assert.deepEqual([...clickHarness.getSelection().ids], ["p1"])

  clickHarness.machine.pointerUp(
    pointer({
      screen: { x: 420 + desktopDragSlop - 1, y: 120 },
      metaKey: true,
    }),
  )
  assert.deepEqual([...clickHarness.getSelection().ids], ["p1", "p2"])
  assert.equal(clickHarness.getLastPreview(), undefined)
  assert.equal(clickHarness.moveCommits.length, 0)

  clickHarness.machine.pointerMove(
    pointer({
      screen: { x: 460, y: 150 },
      metaKey: true,
    }),
  )
  clickHarness.machine.pointerUp(
    pointer({
      screen: { x: 460, y: 150 },
      metaKey: true,
    }),
  )
  assert.equal(clickHarness.getLastPreview(), undefined)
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

  assert.ok(dragHarness.getLastPreview() !== undefined)
  assert.deepEqual([...dragHarness.getSelection().ids], ["p1", "p2"])

  dragHarness.machine.pointerUp(
    pointer({
      screen: { x: 420 + desktopDragSlop + 15, y: 140 },
      metaKey: true,
    }),
  )

  assert.equal(dragHarness.getLastPreview(), undefined)
  assert.equal(dragHarness.moveCommits.length, 1)
  const movedIds = dragHarness.moveCommits[0].placementUpdates.map((entry) => entry.id).sort()
  assert.deepEqual(movedIds, ["p1", "p2"])

  dragHarness.machine.pointerMove(
    pointer({
      screen: { x: 500, y: 180 },
      metaKey: true,
    }),
  )
  dragHarness.machine.pointerUp(
    pointer({
      screen: { x: 500, y: 180 },
      metaKey: true,
    }),
  )
  assert.equal(dragHarness.getLastPreview(), undefined)
  assert.equal(dragHarness.moveCommits.length, 1)
})

test("pointerUp invokes onCommitMove, onCommitResize, and onCommitCrop before clearing preview", () => {
  const moveHarness = createHarness({ initialSelection: selectSingle("p1") })
  moveHarness.machine.pointerDown(
    pointer({ screen: { x: 120, y: 120 }, hit: { kind: "placement", id: "p1" } }),
  )
  moveHarness.machine.pointerMove(pointer({ screen: { x: 170, y: 155 } }))
  moveHarness.machine.pointerUp(pointer({ screen: { x: 170, y: 155 } }))
  assert.deepEqual(moveHarness.events, ["commitMove", "clearPreview"])

  const resizeHarness = createHarness({ initialSelection: selectSingle("p1") })
  resizeHarness.machine.pointerDown(
    pointer({
      screen: { x: 300, y: 200 },
      hit: { kind: "handle", targetKind: "placement", id: "p1", handle: "se" },
    }),
  )
  resizeHarness.machine.pointerMove(pointer({ screen: { x: 350, y: 230 } }))
  resizeHarness.machine.pointerUp(pointer({ screen: { x: 350, y: 230 } }))
  assert.deepEqual(resizeHarness.events, ["commitResize", "clearPreview"])

  const cropHarness = createHarness({ initialSelection: selectSingle("p1"), cropMode: true })
  cropHarness.machine.pointerDown(
    pointer({
      screen: { x: 300, y: 150 },
      hit: { kind: "handle", targetKind: "placement", id: "p1", handle: "e" },
    }),
  )
  cropHarness.machine.pointerMove(pointer({ screen: { x: 250, y: 150 } }))
  cropHarness.machine.pointerUp(pointer({ screen: { x: 250, y: 150 } }))
  assert.deepEqual(cropHarness.events, ["commitCrop", "clearPreview"])
})

test("marquee drag skips duplicate onSelectionChange notifications while selected IDs stay unchanged", () => {
  const harness = createHarness()

  harness.machine.pointerDown(pointer({ screen: { x: 10, y: 10 } }))
  harness.machine.pointerMove(pointer({ screen: { x: 40, y: 40 } }))
  harness.machine.pointerMove(pointer({ screen: { x: 60, y: 60 } }))
  assert.equal(harness.selectionChanges.length, 0)

  harness.machine.pointerMove(pointer({ screen: { x: 150, y: 150 } }))
  assert.equal(harness.selectionChanges.length, 1)
  assert.deepEqual([...harness.getSelection().ids], ["p1"])

  harness.machine.pointerMove(pointer({ screen: { x: 200, y: 170 } }))
  harness.machine.pointerMove(pointer({ screen: { x: 250, y: 190 } }))
  assert.equal(harness.selectionChanges.length, 1)

  harness.machine.pointerMove(pointer({ screen: { x: 450, y: 190 } }))
  assert.equal(harness.selectionChanges.length, 2)
  assert.deepEqual([...harness.getSelection().ids].sort(), ["p1", "p2"])

  harness.machine.pointerMove(pointer({ screen: { x: 500, y: 200 } }))
  harness.machine.pointerUp(pointer({ screen: { x: 500, y: 200 } }))
  assert.equal(harness.selectionChanges.length, 2)
})

test("non-macOS Ctrl+Click toggles multi-selection and Ctrl+Drag performs additive marquee", () => {
  const clickHarness = createHarness({ initialSelection: selectSingle("p1") })

  clickHarness.machine.pointerDown(
    pointer({
      screen: { x: 420, y: 120 },
      ctrlKey: true,
      isMac: false,
      hit: { kind: "placement", id: "p2" },
    }),
  )
  clickHarness.machine.pointerUp(
    pointer({
      screen: { x: 420, y: 120 },
      ctrlKey: true,
      isMac: false,
    }),
  )
  assert.deepEqual([...clickHarness.getSelection().ids].sort(), ["p1", "p2"])

  clickHarness.machine.pointerDown(
    pointer({
      screen: { x: 420, y: 120 },
      ctrlKey: true,
      isMac: false,
      hit: { kind: "placement", id: "p2" },
    }),
  )
  clickHarness.machine.pointerUp(
    pointer({
      screen: { x: 420, y: 120 },
      ctrlKey: true,
      isMac: false,
    }),
  )
  assert.deepEqual([...clickHarness.getSelection().ids], ["p1"])

  const marqueeHarness = createHarness({ initialSelection: selectSingle("p1") })
  marqueeHarness.machine.pointerDown(
    pointer({
      screen: { x: 380, y: 80 },
      ctrlKey: true,
      isMac: false,
    }),
  )
  marqueeHarness.machine.pointerMove(
    pointer({
      screen: { x: 460, y: 180 },
      ctrlKey: true,
      isMac: false,
    }),
  )
  marqueeHarness.machine.pointerUp(
    pointer({
      screen: { x: 460, y: 180 },
      ctrlKey: true,
      isMac: false,
    }),
  )
  assert.deepEqual([...marqueeHarness.getSelection().ids].sort(), ["p1", "p2"])
})

test("macOS Ctrl+Click preserves single selection instead of toggling multi-selection", () => {
  assert.equal(typeof isMacPlatform(), "boolean")

  const macHarness = createHarness({ initialSelection: selectSingle("p1") })
  macHarness.machine.pointerDown(
    pointer({
      screen: { x: 420, y: 120 },
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      isMac: true,
      hit: { kind: "placement", id: "p2" },
    }),
  )
  macHarness.machine.pointerUp(
    pointer({
      screen: { x: 420, y: 120 },
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      isMac: true,
    }),
  )
  assert.deepEqual([...macHarness.getSelection().ids], ["p2"])

  macHarness.machine.pointerDown(
    pointer({
      screen: { x: 20, y: 20 },
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      isMac: true,
    }),
  )
  macHarness.machine.pointerUp(
    pointer({
      screen: { x: 20, y: 20 },
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      isMac: true,
    }),
  )
  assert.deepEqual([...macHarness.getSelection().ids], [])
})

test("handleCanvasStageKeyDown triggers delete on non-input targets and blocks input, textarea, and dialog targets", () => {
  class StubElement {
    readonly tagName: string
    readonly isContentEditable = false
    private readonly role: string | null
    private readonly insideDialog: boolean

    constructor(tagName: string, options?: { role?: string; insideDialog?: boolean }) {
      this.tagName = tagName
      this.role = options?.role ?? null
      this.insideDialog = options?.insideDialog ?? false
    }

    getAttribute(name: string): string | null {
      if (name === "role") return this.role
      return null
    }

    closest(selector: string): StubElement | null {
      const checksDialog = selector.includes('[role="dialog"]')
      const matchesDialog = (this.role === "dialog") || this.insideDialog
      return (checksDialog && matchesDialog) ? this : null
    }
  }

  class StubHTMLElement extends StubElement {}

  const previousElement = Object.getOwnPropertyDescriptor(globalThis, "Element")
  const previousHTMLElement = Object.getOwnPropertyDescriptor(globalThis, "HTMLElement")

  Object.defineProperty(globalThis, "Element", {
    configurable: true,
    writable: true,
    value: StubElement,
  })
  Object.defineProperty(globalThis, "HTMLElement", {
    configurable: true,
    writable: true,
    value: StubHTMLElement,
  })

  try {
    let deleteCount = 0
    const handlers = {
      onDeleteSelection: () => {
        deleteCount += 1
      },
    }

    const createKeyEvent = (key: string, target: EventTarget | null): StageKeyEvent => ({
      key,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      target,
    })

    const trayButton = new StubHTMLElement("BUTTON") as unknown as EventTarget
    const inputElement = new StubHTMLElement("INPUT") as unknown as EventTarget
    const textareaElement = new StubHTMLElement("TEXTAREA") as unknown as EventTarget
    const dialogButton = new StubHTMLElement("BUTTON", { insideDialog: true }) as unknown as EventTarget

    assert.equal(handleCanvasStageKeyDown(createKeyEvent("Delete", trayButton), handlers), true)
    assert.equal(handleCanvasStageKeyDown(createKeyEvent("Backspace", trayButton), handlers), true)
    assert.equal(deleteCount, 2)

    assert.equal(handleCanvasStageKeyDown(createKeyEvent("Delete", inputElement), handlers), false)
    assert.equal(handleCanvasStageKeyDown(createKeyEvent("Backspace", inputElement), handlers), false)
    assert.equal(handleCanvasStageKeyDown(createKeyEvent("Delete", textareaElement), handlers), false)
    assert.equal(handleCanvasStageKeyDown(createKeyEvent("Backspace", textareaElement), handlers), false)
    assert.equal(handleCanvasStageKeyDown(createKeyEvent("Delete", dialogButton), handlers), false)
    assert.equal(handleCanvasStageKeyDown(createKeyEvent("Backspace", dialogButton), handlers), false)
    assert.equal(deleteCount, 2)
  } finally {
    if (previousElement) {
      Object.defineProperty(globalThis, "Element", previousElement)
    } else {
      Reflect.deleteProperty(globalThis, "Element")
    }
    if (previousHTMLElement) {
      Object.defineProperty(globalThis, "HTMLElement", previousHTMLElement)
    } else {
      Reflect.deleteProperty(globalThis, "HTMLElement")
    }
  }
})
