import {
  cropCorner,
  cropEdge,
  cropSourceAtFrame,
  resizeImageCorner,
  resizeImageEdge,
  resizeMemo,
  type GroupResizeHandle,
  type PlacementGeometry,
  type ProjectDocument,
  type Rect,
} from "@/entities/project"

import {
  hitTestMarquee,
  mergeMarqueeSelection,
  normalizeMarqueeRect,
  type HitHandleKind,
  type HitTarget,
} from "./hit-test"
import {
  buildCommitDiff,
  captureSceneSnapshot,
  previewGroupResize,
  previewMemoResize,
  previewPlacementResize,
  translateScenePreview,
  type SceneCommitDiff,
  type ScenePreview,
  type SceneSnapshot,
} from "./scene-snapshot"
import {
  clearSelection,
  selectSingle,
  setSelectionIds,
  toggleSelection,
  type SelectionState,
  type SelectionTargetKind,
} from "./selection"
import type { Point } from "./viewport"

export const desktopDragSlop = 5
export const touchDragSlop = 8
export const touchLongPressMs = 450

const minimumMemoSize = 1
const macPlatformPattern = /mac/i

type NavigatorWithUserAgentData = Navigator & {
  userAgentData?: { platform?: string }
}

type AdditiveModifierInput = {
  metaKey: boolean
  ctrlKey?: boolean
  shiftKey: boolean
  isMac?: boolean
}

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false
  const uaData = (navigator as NavigatorWithUserAgentData).userAgentData
  const primaryPlatform = uaData?.platform || navigator.platform
  const fallbackAgent = navigator.userAgent ?? ""
  const platform = primaryPlatform || fallbackAgent
  return macPlatformPattern.test(platform)
}

function isAdditiveModifier(input: AdditiveModifierInput): boolean {
  const mac = input.isMac ?? isMacPlatform()
  if (mac) {
    return input.metaKey || input.shiftKey
  }
  const primary = input.metaKey || Boolean(input.ctrlKey)
  return primary || input.shiftKey
}

const groupHandleMap: Record<HitHandleKind, GroupResizeHandle> = {
  nw: "top-left",
  n: "top",
  ne: "top-right",
  e: "right",
  se: "bottom-right",
  s: "bottom",
  sw: "bottom-left",
  w: "left",
}

export type InteractionState =
  | { kind: "idle" }
  | {
      kind: "pointing"
      pointerId: number
      originScreen: Point
      originWorld: Point
      hit?: HitTarget
      pointerType: string
      additiveModifier: boolean
      baseSelection: ReadonlySet<string>
      longPressTriggered: boolean
    }
  | { kind: "panning"; pointerId: number; lastScreen: Point }
  | {
      kind: "marquee"
      pointerId: number
      originWorld: Point
      currentWorld: Point
      additive: boolean
      baseSelection: ReadonlySet<string>
      lastSelection: SelectionState
    }
  | {
      kind: "moving"
      pointerId: number
      originWorld: Point
      currentWorld: Point
      snapshot: SceneSnapshot
      preview: ScenePreview
    }
  | {
      kind: "resizing"
      pointerId: number
      targetKind: SelectionTargetKind
      targetId: string
      handle: HitHandleKind
      originWorld: Point
      currentWorld: Point
      snapshot: SceneSnapshot
      preview: ScenePreview
    }
  | {
      kind: "cropping"
      pointerId: number
      targetId: string
      handle: HitHandleKind
      originWorld: Point
      currentWorld: Point
      snapshot: SceneSnapshot
      preview: ScenePreview
    }
  | {
      kind: "pinching"
      lastCenter: Point
      lastDistance: number
      lockedUntilRelease: boolean
    }

export type PointerInput = {
  pointerId: number
  pointerType: string
  button: number
  screen: Point
  world: Point
  metaKey: boolean
  ctrlKey?: boolean
  shiftKey: boolean
  isMac?: boolean
  hit?: HitTarget
}

export type InteractionMachineHost = {
  getDocument: () => ProjectDocument
  getSelection: () => SelectionState
  isHandMode: () => boolean
  isCropMode: () => boolean
  isGesturesEnabled: () => boolean
  onSelectionChange: (next: SelectionState) => void
  onMarqueeChange: (rect: Rect | undefined) => void
  onPreviewChange: (preview: ScenePreview | undefined) => void
  onCommitMove: (diff: SceneCommitDiff) => void
  onCommitResize: (diff: SceneCommitDiff) => void
  onCommitCrop: (placementId: string, change: PlacementGeometry) => void
  onCameraPan: (dx: number, dy: number) => void
  onCameraPinch: (center: Point, factor: number, panDx: number, panDy: number) => void
  onCancelRestore: () => void
  onTapMemo?: (memoId: string) => void
  scheduleTimeout?: (fn: () => void, ms: number) => number
  cancelTimeout?: (id: number) => void
}

function screenDistance(start: Point, end: Point): number {
  return Math.hypot(end.x - start.x, end.y - start.y)
}

function readPinchMetrics(pointers: ReadonlyMap<number, Point>): { center: Point; distance: number } {
  const iterator = pointers.values()
  const first = iterator.next().value ?? { x: 0, y: 0 }
  const second = iterator.next().value ?? first
  return {
    center: {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
    },
    distance: Math.hypot(second.x - first.x, second.y - first.y),
  }
}

function isCornerHandle(handle: HitHandleKind): handle is "nw" | "ne" | "sw" | "se" {
  return handle === "nw" || handle === "ne" || handle === "sw" || handle === "se"
}

function hasCommitChanges(diff: SceneCommitDiff): boolean {
  const hasObjects = (diff.placementUpdates.length > 0) || (diff.groupResizes.length > 0)
  const hasMemos = (diff.memoMoves.length > 0) || (diff.memoResizes.length > 0)
  return hasObjects || hasMemos
}

function sameSelection(current: SelectionState, next: SelectionState): boolean {
  if (current.primaryId !== next.primaryId) return false
  if (current.touchMultiSelect !== next.touchMultiSelect) return false
  if (current.ids.size !== next.ids.size) return false
  for (const id of next.ids) {
    if (!current.ids.has(id)) return false
  }
  return true
}

function computePlacementResizePreview(
  document: ProjectDocument,
  snapshot: SceneSnapshot,
  targetId: string,
  handle: HitHandleKind,
  delta: Point,
): ScenePreview {
  const base = snapshot.placements.get(targetId)
  if (!base) return translateScenePreview(snapshot, 0, 0)
  const placement = document.placements.find((item) => item.id === targetId)
  const frame = { width: base.width, height: base.height, keepRatio: placement?.keepRatio }

  if (isCornerHandle(handle)) {
    const horizontalEdge = handle === "nw" || handle === "sw" ? "left" : "right"
    const verticalEdge = handle === "nw" || handle === "ne" ? "top" : "bottom"
    const next = resizeImageCorner(frame, horizontalEdge, verticalEdge, delta)
    return previewPlacementResize(snapshot, targetId, {
      ...base,
      x: base.x + next.dx,
      y: base.y + next.dy,
      width: next.width,
      height: next.height,
    })
  }

  const edge = handle === "n" ? "top" : handle === "s" ? "bottom" : handle === "w" ? "left" : "right"
  const axisDelta = handle === "w" || handle === "e" ? delta.x : delta.y
  const next = resizeImageEdge(frame, edge, axisDelta)
  return previewPlacementResize(snapshot, targetId, {
    ...base,
    x: base.x + next.dx,
    y: base.y + next.dy,
    width: next.width,
    height: next.height,
  })
}

function computeMemoResizePreview(
  document: ProjectDocument,
  snapshot: SceneSnapshot,
  targetId: string,
  handle: HitHandleKind,
  delta: Point,
): ScenePreview {
  const base = snapshot.memos.get(targetId)
  const memo = document.memos.find((item) => item.id === targetId)
  if (!base || !memo) return translateScenePreview(snapshot, 0, 0)

  const hasEast = handle === "e" || handle === "ne" || handle === "se"
  const hasWest = handle === "w" || handle === "nw" || handle === "sw"
  const hasSouth = handle === "s" || handle === "sw" || handle === "se"
  const hasNorth = handle === "n" || handle === "nw" || handle === "ne"

  const nextWidth = hasEast
    ? Math.max(minimumMemoSize, base.width + delta.x)
    : hasWest
      ? Math.max(minimumMemoSize, base.width - delta.x)
      : base.width
  const nextHeight = hasSouth
    ? Math.max(minimumMemoSize, base.height + delta.y)
    : hasNorth
      ? Math.max(minimumMemoSize, base.height - delta.y)
      : base.height
  const dx = hasWest ? base.width - nextWidth : 0
  const dy = hasNorth ? base.height - nextHeight : 0

  const resized = resizeMemo(
    { ...memo, x: base.x, y: base.y, width: base.width, height: base.height },
    { width: nextWidth, height: nextHeight, dx, dy },
  )

  return previewMemoResize(snapshot, targetId, {
    id: targetId,
    x: resized.x ?? base.x,
    y: resized.y ?? base.y,
    width: resized.width,
    height: resized.height,
  })
}

function computeResizePreview(
  document: ProjectDocument,
  snapshot: SceneSnapshot,
  targetKind: SelectionTargetKind,
  targetId: string,
  handle: HitHandleKind,
  delta: Point,
): ScenePreview {
  if (targetKind === "group") {
    return previewGroupResize(snapshot, targetId, groupHandleMap[handle], delta)
  }
  if (targetKind === "memo") {
    return computeMemoResizePreview(document, snapshot, targetId, handle, delta)
  }
  return computePlacementResizePreview(document, snapshot, targetId, handle, delta)
}

function computeCropPreview(
  document: ProjectDocument,
  snapshot: SceneSnapshot,
  targetId: string,
  handle: HitHandleKind,
  delta: Point,
): ScenePreview {
  const base = snapshot.placements.get(targetId)
  const placement = document.placements.find((item) => item.id === targetId)
  const asset = placement ? document.assets.find((item) => item.id === placement.assetId) : undefined
  if (!base || !asset) return translateScenePreview(snapshot, 0, 0)

  const baseRect: Rect = { x: 0, y: 0, width: base.width, height: base.height }
  const source = cropSourceAtFrame(baseRect, asset, base.crop)
  const result = isCornerHandle(handle)
    ? cropCorner(
        baseRect,
        source,
        handle === "nw" || handle === "sw" ? "left" : "right",
        handle === "nw" || handle === "ne" ? "top" : "bottom",
        delta,
      )
    : cropEdge(
        baseRect,
        source,
        handle === "n" ? "top" : handle === "s" ? "bottom" : handle === "w" ? "left" : "right",
        handle === "w" || handle === "e" ? delta.x : delta.y,
      )

  const samePosition = result.frame.x === baseRect.x && result.frame.y === baseRect.y
  const sameSize = result.frame.width === baseRect.width && result.frame.height === baseRect.height
  if (samePosition && sameSize) {
    return translateScenePreview(snapshot, 0, 0)
  }

  return previewPlacementResize(snapshot, targetId, {
    id: targetId,
    x: base.x + result.frame.x,
    y: base.y + result.frame.y,
    width: result.frame.width,
    height: result.frame.height,
    crop: result.source,
  })
}

export function createInteractionMachine(host: InteractionMachineHost) {
  let state: InteractionState = { kind: "idle" }
  const activePointers = new Map<number, Point>()
  let longPressTimer: number | undefined

  const schedule = host.scheduleTimeout ?? ((fn: () => void, ms: number) => window.setTimeout(fn, ms))
  const cancel = host.cancelTimeout ?? ((id: number) => window.clearTimeout(id))

  function clearLongPress() {
    if (longPressTimer !== undefined) {
      cancel(longPressTimer)
      longPressTimer = undefined
    }
  }

  function cancelAll() {
    clearLongPress()
    activePointers.clear()
    const shouldRestore =
      state.kind === "moving" ||
      state.kind === "resizing" ||
      state.kind === "cropping" ||
      state.kind === "marquee" ||
      state.kind === "pointing"
    state = { kind: "idle" }
    if (shouldRestore) {
      host.onMarqueeChange(undefined)
      host.onPreviewChange(undefined)
      host.onCancelRestore()
    }
  }

  function pointerDown(input: PointerInput) {
    if (input.pointerType !== "touch" && input.button !== 0) return

    activePointers.set(input.pointerId, input.screen)

    if (activePointers.size >= 2) {
      clearLongPress()
      const hadPreview = state.kind === "moving" || state.kind === "resizing" || state.kind === "cropping"
      const hadMarquee = state.kind === "marquee"
      const metrics = readPinchMetrics(activePointers)
      state = {
        kind: "pinching",
        lastCenter: metrics.center,
        lastDistance: metrics.distance,
        lockedUntilRelease: true,
      }
      if (hadMarquee) host.onMarqueeChange(undefined)
      if (hadPreview) {
        host.onPreviewChange(undefined)
        host.onCancelRestore()
      }
      return
    }

    if (state.kind === "pinching" && state.lockedUntilRelease) {
      return
    }

    if (host.isHandMode()) {
      state = { kind: "panning", pointerId: input.pointerId, lastScreen: input.screen }
      return
    }

    if (input.hit?.kind === "handle") {
      const snapshot = captureSceneSnapshot(host.getDocument(), new Set([input.hit.id]))
      const preview = translateScenePreview(snapshot, 0, 0)
      if (host.isCropMode() && input.hit.targetKind === "placement") {
        state = {
          kind: "cropping",
          pointerId: input.pointerId,
          targetId: input.hit.id,
          handle: input.hit.handle,
          originWorld: input.world,
          currentWorld: input.world,
          snapshot,
          preview,
        }
      } else {
        state = {
          kind: "resizing",
          pointerId: input.pointerId,
          targetKind: input.hit.targetKind,
          targetId: input.hit.id,
          handle: input.hit.handle,
          originWorld: input.world,
          currentWorld: input.world,
          snapshot,
          preview,
        }
      }
      return
    }

    const selection = host.getSelection()
    const baseSelection = new Set(selection.ids)
    state = {
      kind: "pointing",
      pointerId: input.pointerId,
      originScreen: input.screen,
      originWorld: input.world,
      hit: input.hit,
      pointerType: input.pointerType,
      additiveModifier: isAdditiveModifier(input),
      baseSelection,
      longPressTriggered: false,
    }

    if (input.pointerType === "touch" && input.hit !== undefined && !selection.touchMultiSelect) {
      const hitId = input.hit.id
      const pointerId = input.pointerId
      clearLongPress()
      longPressTimer = schedule(() => {
        longPressTimer = undefined
        if (state.kind !== "pointing" || state.pointerId !== pointerId) return
        state = { ...state, longPressTriggered: true }
        const current = host.getSelection()
        host.onSelectionChange(toggleSelection({ ...current, touchMultiSelect: true }, hitId, true))
      }, touchLongPressMs)
    }
  }

  function pointerMove(input: PointerInput) {
    if (!activePointers.has(input.pointerId)) return
    activePointers.set(input.pointerId, input.screen)

    if (state.kind === "pinching") {
      if (activePointers.size === 2 && host.isGesturesEnabled()) {
        const metrics = readPinchMetrics(activePointers)
        const prevCenter = state.lastCenter
        const hasDistance = state.lastDistance > 0 && metrics.distance > 0
        const factor = hasDistance ? metrics.distance / state.lastDistance : 1
        const panDx = metrics.center.x - prevCenter.x
        const panDy = metrics.center.y - prevCenter.y
        state = {
          ...state,
          lastCenter: metrics.center,
          lastDistance: metrics.distance,
        }
        host.onCameraPinch(prevCenter, factor, panDx, panDy)
      }
      return
    }

    if (state.kind === "panning" && state.pointerId === input.pointerId) {
      const dx = input.screen.x - state.lastScreen.x
      const dy = input.screen.y - state.lastScreen.y
      state = { ...state, lastScreen: input.screen }
      host.onCameraPan(dx, dy)
      return
    }

    if (state.kind === "pointing" && state.pointerId === input.pointerId) {
      const distance = screenDistance(state.originScreen, input.screen)
      const slop = state.pointerType === "touch" ? touchDragSlop : desktopDragSlop
      if (distance < slop) return

      clearLongPress()
      if (state.longPressTriggered) return

      if (!state.hit) {
        if (state.pointerType === "touch") {
          const dx = input.screen.x - state.originScreen.x
          const dy = input.screen.y - state.originScreen.y
          state = { kind: "panning", pointerId: input.pointerId, lastScreen: input.screen }
          host.onCameraPan(dx, dy)
          return
        }
        const additive = state.additiveModifier
        const originWorld = state.originWorld
        const baseSelection = state.baseSelection
        const rect = normalizeMarqueeRect(originWorld, input.world)
        const hitIds = hitTestMarquee(host.getDocument(), rect)
        const merged = mergeMarqueeSelection(baseSelection, hitIds, additive)
        const nextSelection = setSelectionIds(merged, false)
        const currentSelection = host.getSelection()
        const selectionChanged = !sameSelection(currentSelection, nextSelection)
        state = {
          kind: "marquee",
          pointerId: input.pointerId,
          originWorld,
          currentWorld: input.world,
          additive,
          baseSelection,
          lastSelection: selectionChanged ? nextSelection : currentSelection,
        }
        host.onMarqueeChange(rect)
        if (selectionChanged) {
          host.onSelectionChange(nextSelection)
        }
        return
      }

      const hitId = state.hit.id
      if (state.pointerType === "touch") {
        const selection = host.getSelection()
        if (selection.ids.has(hitId)) {
          const snapshot = captureSceneSnapshot(host.getDocument(), selection.ids)
          const dx = input.world.x - state.originWorld.x
          const dy = input.world.y - state.originWorld.y
          const preview = translateScenePreview(snapshot, dx, dy)
          state = {
            kind: "moving",
            pointerId: input.pointerId,
            originWorld: state.originWorld,
            currentWorld: input.world,
            snapshot,
            preview,
          }
          host.onPreviewChange(preview)
          return
        }
        const dx = input.screen.x - state.originScreen.x
        const dy = input.screen.y - state.originScreen.y
        state = { kind: "panning", pointerId: input.pointerId, lastScreen: input.screen }
        host.onCameraPan(dx, dy)
        return
      }

      let nextSelection = host.getSelection()
      if (state.additiveModifier) {
        nextSelection = toggleSelection(nextSelection, hitId, nextSelection.touchMultiSelect)
        host.onSelectionChange(nextSelection)
      } else if (!nextSelection.ids.has(hitId)) {
        nextSelection = selectSingle(hitId)
        host.onSelectionChange(nextSelection)
      }
      const snapshot = captureSceneSnapshot(host.getDocument(), nextSelection.ids)
      const dx = input.world.x - state.originWorld.x
      const dy = input.world.y - state.originWorld.y
      const preview = translateScenePreview(snapshot, dx, dy)
      state = {
        kind: "moving",
        pointerId: input.pointerId,
        originWorld: state.originWorld,
        currentWorld: input.world,
        snapshot,
        preview,
      }
      host.onPreviewChange(preview)
      return
    }

    if ((state.kind === "marquee") && (state.pointerId === input.pointerId)) {
      const rect = normalizeMarqueeRect(state.originWorld, input.world)
      const hitIds = hitTestMarquee(host.getDocument(), rect)
      const merged = mergeMarqueeSelection(state.baseSelection, hitIds, state.additive)
      const nextSelection = setSelectionIds(merged, false)
      const selectionChanged = !sameSelection(state.lastSelection, nextSelection)
      state = {
        ...state,
        currentWorld: input.world,
        lastSelection: selectionChanged ? nextSelection : state.lastSelection,
      }
      host.onMarqueeChange(rect)
      if (selectionChanged) {
        host.onSelectionChange(nextSelection)
      }
      return
    }

    if (state.kind === "moving" && state.pointerId === input.pointerId) {
      const dx = input.world.x - state.originWorld.x
      const dy = input.world.y - state.originWorld.y
      const preview = translateScenePreview(state.snapshot, dx, dy)
      state = { ...state, currentWorld: input.world, preview }
      host.onPreviewChange(preview)
      return
    }

    if (state.kind === "resizing" && state.pointerId === input.pointerId) {
      const delta = {
        x: input.world.x - state.originWorld.x,
        y: input.world.y - state.originWorld.y,
      }
      const preview = computeResizePreview(
        host.getDocument(),
        state.snapshot,
        state.targetKind,
        state.targetId,
        state.handle,
        delta,
      )
      state = { ...state, currentWorld: input.world, preview }
      host.onPreviewChange(preview)
      return
    }

    if (state.kind === "cropping" && state.pointerId === input.pointerId) {
      const delta = {
        x: input.world.x - state.originWorld.x,
        y: input.world.y - state.originWorld.y,
      }
      const preview = computeCropPreview(
        host.getDocument(),
        state.snapshot,
        state.targetId,
        state.handle,
        delta,
      )
      state = { ...state, currentWorld: input.world, preview }
      host.onPreviewChange(preview)
    }
  }

  function pointerUp(input: PointerInput) {
    if (!activePointers.has(input.pointerId)) return
    activePointers.delete(input.pointerId)

    if (state.kind === "pinching") {
      if (activePointers.size === 0) {
        state = { kind: "idle" }
      }
      return
    }

    clearLongPress()

    if (state.kind === "pointing" && state.pointerId === input.pointerId) {
      const finished = state
      state = { kind: "idle" }
      if (!finished.longPressTriggered) {
        if (!finished.hit) {
          if (!finished.additiveModifier) {
            host.onSelectionChange(clearSelection())
          }
        } else {
          const current = host.getSelection()
          if (finished.additiveModifier || current.touchMultiSelect) {
            host.onSelectionChange(toggleSelection(current, finished.hit.id, current.touchMultiSelect))
          } else {
            host.onSelectionChange(selectSingle(finished.hit.id))
            if (finished.pointerType === "touch" && finished.hit.kind === "memo") {
              host.onTapMemo?.(finished.hit.id)
            }
          }
        }
      }
      return
    }

    if (state.kind === "marquee" && state.pointerId === input.pointerId) {
      state = { kind: "idle" }
      host.onMarqueeChange(undefined)
      return
    }

    if ((state.kind === "moving") && (state.pointerId === input.pointerId)) {
      const diff = buildCommitDiff(state.snapshot, state.preview)
      state = { kind: "idle" }
      if (hasCommitChanges(diff)) {
        host.onCommitMove(diff)
      }
      host.onPreviewChange(undefined)
      return
    }

    if ((state.kind === "resizing") && (state.pointerId === input.pointerId)) {
      const resizedGroupId = state.targetKind === "group" ? state.targetId : undefined
      const diff = buildCommitDiff(state.snapshot, state.preview, resizedGroupId)
      state = { kind: "idle" }
      if (hasCommitChanges(diff)) {
        host.onCommitResize(diff)
      }
      host.onPreviewChange(undefined)
      return
    }

    if ((state.kind === "cropping") && (state.pointerId === input.pointerId)) {
      const targetId = state.targetId
      const diff = buildCommitDiff(state.snapshot, state.preview)
      state = { kind: "idle" }
      const change = diff.placementUpdates.find((entry) => entry.id === targetId)?.change
      if (change !== undefined) {
        host.onCommitCrop(targetId, change)
      }
      host.onPreviewChange(undefined)
      return
    }

    if (state.kind === "panning" && state.pointerId === input.pointerId) {
      state = { kind: "idle" }
    }
  }

  function pointerCancel(pointerId: number) {
    activePointers.delete(pointerId)
    cancelAll()
  }

  function lostPointerCapture(pointerId: number) {
    if (!activePointers.has(pointerId)) return
    cancelAll()
  }

  function dispose() {
    cancelAll()
  }

  return {
    getState: () => state,
    pointerDown,
    pointerMove,
    pointerUp,
    pointerCancel,
    lostPointerCapture,
    cancelAll,
    dispose,
  }
}
