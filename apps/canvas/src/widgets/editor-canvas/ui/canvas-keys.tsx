import type { KeyboardEvent, ReactNode } from "react"

import {
  cropCorner,
  cropEdge,
  cropSourceAtFrame,
  edgePoint,
  resizeImageCorner,
  resizeImageEdge,
  type ChangedSize,
  type MemoSide,
  type PlacementGeometry,
  type PlacementResizeMode,
  type ProjectDocument,
} from "@/entities/project"

import {
  resolvePrimarySelection,
  resolveSelectionTarget,
  type SelectionState,
  type SelectionTargetKind,
} from "../model/selection"
import type { Point, Viewport } from "../model/viewport"

const sides = { left: "왼쪽", right: "오른쪽", top: "위쪽", bottom: "아래쪽" }
const horizontalEdges = ["left", "right"] as const
const verticalEdges = ["top", "bottom"] as const
const arrows = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
} as const
const minimumMemoSize = 1
const nudgeNormalStep = 1
const nudgeLargeStep = 10
const modalDialogSelector = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]'

export type StageKeyEvent = {
  key: string
  code?: string
  repeat?: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  isComposing?: boolean
  nativeEvent?: { isComposing?: boolean }
  target: EventTarget | null
}

type TrackedStageKeyEvent = StageKeyEvent | { readonly isComposing?: boolean }

const handledStageKeyEvents = new WeakSet<TrackedStageKeyEvent>()

export type CanvasStageKeyHandlers = {
  disabled?: boolean
  onDeleteSelection?: () => void
  onCopy?: () => void
  onPaste?: () => void
  onNudge?: (dx: number, dy: number) => void
  onCancel?: () => void
}

export type CanvasKeysProps = {
  document: ProjectDocument
  selection: SelectionState
  mode: PlacementResizeMode
  view: Viewport
  onNudge?: (dx: number, dy: number) => void
  onCopy?: () => void
  onPaste?: () => void
  onDeleteSelection?: () => void
  onEditMemo?: (id: string) => void
  onResizePlacement?: (placementId: string, change: PlacementGeometry) => void
  onResizeMemo?: (memoId: string, size: ChangedSize & { dx?: number; dy?: number }) => void
}

type ResizeKeyProps = {
  label: string
  point: Point
  view: Viewport
  onResize: (delta: Point) => void
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true
  if (target.isContentEditable) return true
  const editable = target.getAttribute("contenteditable")
  return editable === "" || editable === "true" || editable === "plaintext-only"
}

function isInsideModalDialog(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(target.closest(modalDialogSelector))
}

function isResizeKeyTarget(target: EventTarget | null): boolean {
  return (target instanceof HTMLButtonElement) && target.classList.contains("canvas-resize-key")
}

export function handleCanvasStageKeyDown(event: StageKeyEvent, handlers: CanvasStageKeyHandlers): boolean {
  if (handlers.disabled) return false
  const trackedEvent: TrackedStageKeyEvent = event.nativeEvent ?? event
  if (handledStageKeyEvents.has(trackedEvent)) return false
  const composing = Boolean(event.isComposing || event.nativeEvent?.isComposing)
  const blockedTarget = isEditableTarget(event.target) || isInsideModalDialog(event.target)
  if (composing || blockedTarget) return false

  const noAltOrCtrl = (!event.altKey) && (!event.ctrlKey)
  const noMetaOrShift = (!event.metaKey) && (!event.shiftKey)
  const noModifier = noAltOrCtrl && noMetaOrShift
  if ((event.key === "Escape") && noModifier) {
    if (!handlers.onCancel) return false
    handlers.onCancel()
    handledStageKeyEvents.add(trackedEvent)
    return true
  }

  const primaryModifier = (event.metaKey || event.ctrlKey) && (!event.altKey)
  const normalizedKey = event.key.toLowerCase()
  const isPlainPrimary = primaryModifier && (!event.shiftKey)
  if (isPlainPrimary && (normalizedKey === "c")) {
    if (event.repeat || (!handlers.onCopy)) return false
    handlers.onCopy()
    handledStageKeyEvents.add(trackedEvent)
    return true
  }

  if (isPlainPrimary && (normalizedKey === "v")) {
    if (event.repeat || (!handlers.onPaste)) return false
    handlers.onPaste()
    handledStageKeyEvents.add(trackedEvent)
    return true
  }

  const isDeleteKey = (event.key === "Delete") || (event.key === "Backspace")
  if (isDeleteKey && noModifier) {
    if (event.repeat || (!handlers.onDeleteSelection)) return false
    handlers.onDeleteSelection()
    handledStageKeyEvents.add(trackedEvent)
    return true
  }

  const noNonShiftModifier = noAltOrCtrl && (!event.metaKey)
  if ((event.key in arrows) && noNonShiftModifier) {
    if (!handlers.onNudge) return false
    const direction = arrows[event.key as keyof typeof arrows]
    const step = event.shiftKey ? nudgeLargeStep : nudgeNormalStep
    handlers.onNudge(direction.x * step, direction.y * step)
    handledStageKeyEvents.add(trackedEvent)
    return true
  }

  return false
}

function ResizeKey({ label, point, view, onResize }: ResizeKeyProps) {
  function resize(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.target !== event.currentTarget) return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (!(event.key in arrows)) return
    const direction = arrows[event.key as keyof typeof arrows]
    const step = event.shiftKey ? nudgeLargeStep : nudgeNormalStep
    onResize({ x: direction.x * step, y: direction.y * step })
  }

  return (
    <button
      type="button"
      className="canvas-resize-key"
      aria-label={label}
      onKeyDown={resize}
      style={{ left: view.x + (point.x * view.scale), top: view.y + (point.y * view.scale) }}
    />
  )
}

function resolveSingleTarget(
  document: ProjectDocument,
  selection: SelectionState,
): { kind: SelectionTargetKind; id: string } | undefined {
  if (selection.ids.size !== 1) return undefined
  return resolveSelectionTarget(document, resolvePrimarySelection(selection))
}

export function CanvasKeys({
  document,
  selection,
  mode,
  view,
  onNudge,
  onCopy,
  onPaste,
  onDeleteSelection,
  onEditMemo,
  onResizePlacement,
  onResizeMemo,
}: CanvasKeysProps) {
  const target = resolveSingleTarget(document, selection)
  if (!target) return null

  function handleContainerKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    handleCanvasStageKeyDown(event, {
      onDeleteSelection,
      onCopy,
      onPaste,
      onNudge: isResizeKeyTarget(event.target) ? undefined : onNudge,
    })
  }

  if (target.kind === "placement") {
    const placement = document.placements.find(({ id }) => id === target.id)
    const asset = placement ? document.assets.find(({ id }) => id === placement.assetId) : undefined
    if (!placement || !asset) return null

    const frame = { ...placement, keepRatio: mode === "ratio" }
    const cropFrame = { ...frame, x: 0, y: 0 }
    const source = mode === "crop" ? cropSourceAtFrame(cropFrame, asset, placement.crop) : undefined

    function saveCrop(next: ReturnType<typeof cropEdge>) {
      if (next.frame === cropFrame) return
      const { x: dx, y: dy, width, height } = next.frame
      saveSize({ kind: "crop", width, height, dx, dy, crop: next.source })
    }

    function saveSize(change: PlacementGeometry) {
      if (!placement) return
      onResizePlacement?.(placement.id, change)
    }

    function edgeControl(side: MemoSide): ReactNode {
      return (
        <ResizeKey
          key={side}
          label={`이미지 ${sides[side]} 조절점`}
          point={edgePoint(frame, side)}
          view={view}
          onResize={({ x, y }) => {
            const delta = side === "left" || side === "right" ? x : y
            if (!delta) return
            if (source) saveCrop(cropEdge(cropFrame, source, side, delta))
            else saveSize({ kind: "size", ...resizeImageEdge(frame, side, delta) })
          }}
        />
      )
    }

    return (
      <div className="canvas-key-controls" onKeyDown={handleContainerKeyDown}>
        {horizontalEdges.flatMap((horizontal) => verticalEdges.map((vertical) => {
          const corner = { x: edgePoint(frame, horizontal).x, y: edgePoint(frame, vertical).y }
          return (
            <ResizeKey
              key={`${horizontal}-${vertical}`}
              label={`이미지 ${sides[horizontal]} ${sides[vertical]} 조절점`}
              point={corner}
              view={view}
              onResize={(delta) => {
                if (source) saveCrop(cropCorner(cropFrame, source, horizontal, vertical, delta))
                else saveSize({ kind: "size", ...resizeImageCorner(frame, horizontal, vertical, delta) })
              }}
            />
          )
        }))}
        {horizontalEdges.map(edgeControl)}
        {verticalEdges.map(edgeControl)}
      </div>
    )
  }

  if (target.kind === "memo") {
    const memo = document.memos.find(({ id }) => id === target.id)
    if (!memo || memo.hidden) return null

    const memoRect = { x: memo.x ?? 0, y: memo.y ?? 0, width: memo.width, height: memo.height }
    const rightPoint = { x: memoRect.x + memoRect.width, y: memoRect.y + (memoRect.height / 2) }
    const bottomPoint = { x: memoRect.x + (memoRect.width / 2), y: memoRect.y + memoRect.height }
    const cornerPoint = { x: memoRect.x + memoRect.width, y: memoRect.y + memoRect.height }

    return (
      <div className="canvas-key-controls" onKeyDown={handleContainerKeyDown}>
        <ResizeKey
          label="메모 오른쪽 조절점"
          point={rightPoint}
          view={view}
          onResize={({ x }) => {
            if (!x) return
            const width = Math.max(minimumMemoSize, memoRect.width + x)
            onResizeMemo?.(memo.id, { width })
          }}
        />
        <ResizeKey
          label="메모 아래쪽 조절점"
          point={bottomPoint}
          view={view}
          onResize={({ y }) => {
            if (!y) return
            const height = Math.max(minimumMemoSize, memoRect.height + y)
            onResizeMemo?.(memo.id, { height })
          }}
        />
        <ResizeKey
          label="메모 오른쪽 아래쪽 조절점"
          point={cornerPoint}
          view={view}
          onResize={({ x, y }) => {
            if (!x && !y) return
            const width = Math.max(minimumMemoSize, memoRect.width + x)
            const height = Math.max(minimumMemoSize, memoRect.height + y)
            onResizeMemo?.(memo.id, { width, height })
          }}
        />
        {onEditMemo && (
          <button
            type="button"
            className="canvas-memo-key"
            aria-label="메모 편집"
            style={{
              left: view.x + (memoRect.x * view.scale),
              top: view.y + (memoRect.y * view.scale),
              width: memoRect.width * view.scale,
              height: memoRect.height * view.scale,
            }}
            onClick={() => onEditMemo(memo.id)}
          />
        )}
      </div>
    )
  }

  return null
}
