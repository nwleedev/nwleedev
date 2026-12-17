import type Konva from "konva"
import {
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type PropsWithChildren,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import { Group, Layer, Stage } from "react-konva"

import {
  badgeGap,
  badgeHeight,
  buildSceneOrder,
  groupContentBounds,
  memoTextRect,
  readMemoBodies,
  resolveBorderStyle,
  type Asset,
  type BorderStyle,
  type ChangedSize,
  type GroupLayoutDirection,
  type ImageGroup,
  type Memo,
  type Placement,
  type PlacementGeometry,
  type PlacementResizeMode,
  type ProjectDocument,
  type Rect,
  type SceneCommitInput,
  type Size,
} from "@/entities/project"
import {
  GroupTray,
  ImageTray,
  MemoField,
  MemoTray,
  useMemoUpdates,
} from "@/features/edit-project"
import {
  listenForBrowserZoomWheel,
  listenForPinch,
  observeElementBounds,
  trackBounds,
  wheelUnitInPixels,
} from "@/shared/input"
import { observeSize } from "@/shared/observe"

import { useCameraScale, type CameraStore } from "../model/camera-store"
import {
  computeSceneContentBounds,
  hitTestWorldPoint,
  type HitHandleKind,
  type HitTarget,
} from "../model/hit-test"
import { createInteractionMachine, isMacPlatform } from "../model/interaction-machine"
import { observePhotoPaint } from "../model/photo-paint"
import { createPreviewStore, type PreviewStore } from "../model/preview-store"
import type { SceneCommitDiff, ScenePreview } from "../model/scene-snapshot"
import {
  emptySelection,
  selectSingle,
  type SelectionState,
  type SelectionTargetKind,
} from "../model/selection"
import { computeObjectTrayPosition, type TrayObstacles } from "../model/tray-position"
import { readMemoViewport, useMemoViewportOffset } from "../model/use-memo-viewport"
import { fitViewport, initialViewport, zoomTo, type Point, type Viewport } from "../model/viewport"
import { CanvasAsset } from "./canvas-asset"
import { CanvasGroup } from "./canvas-group"
import { CanvasKeys, handleCanvasStageKeyDown } from "./canvas-keys"
import { CanvasMemo } from "./canvas-memo"
import { readCanvasPaint, type CanvasPaint } from "./canvas-paint"
import { CanvasFit, CanvasMode, CanvasZoom } from "./canvas-tools"
import { InteractionLayer } from "./interaction-layer"
import { OverlayLayer, type ArrivalRingEntry } from "./overlay-layer"

const wheelRate = 0.002
const zoomStep = 1.25
const wheelPixelSteps = [40, 100, 120]

type CanvasSurface = { size: Size; paint: CanvasPaint }
type MemoEditing = { id: string; viewport: ReturnType<typeof readMemoViewport> }
type BoundsTracker = ReturnType<typeof trackBounds>
type TrayTarget = {
  targetRect: Rect
  targetTopBoundary: number
  targetBottomBoundary: number
}
type TrayContextState = {
  enabled: boolean
  selectedId?: string
}

function readElementOffsetRect(element: HTMLElement): DOMRect {
  let x = 0
  let y = 0
  let fixed = false
  for (
    let current: HTMLElement | null = element;
    current;
    current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null
  ) {
    if (getComputedStyle(current).position === "fixed") fixed = true
    x += current.offsetLeft
    y += current.offsetTop
    if (current !== element) {
      x += current.clientLeft
      y += current.clientTop
    }
  }
  if (!fixed) {
    x -= window.scrollX
    y -= window.scrollY
  }
  if (getComputedStyle(element).position !== "fixed") {
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const isDocumentRoot = (ancestor === window.document.body) || (ancestor === window.document.documentElement)
      if (isDocumentRoot) break
      x -= ancestor.scrollLeft
      y -= ancestor.scrollTop
      if (getComputedStyle(ancestor).position === "fixed") break
    }
  }
  return new DOMRect(x, y, element.offsetWidth, element.offsetHeight)
}

function createElementBoundsTracker(
  element: HTMLElement,
  onChange?: () => void,
): BoundsTracker {
  let bounds: DOMRect | undefined
  const subscription = observeElementBounds(element, (rect) => {
    bounds = rect
    onChange?.()
  })
  return {
    read() {
      if (!bounds) return readElementOffsetRect(element)
      const hiddenStale = (bounds.width <= 0) && (element.offsetWidth > 0)
      if (hiddenStale) return readElementOffsetRect(element)
      const visibleStale = (bounds.width > 0) && (element.offsetWidth <= 0)
      if (visibleStale) return new DOMRect(0, 0, 0, 0)
      return bounds
    },
    unsubscribe: subscription.unsubscribe,
  }
}

export type CanvasStageProps = PropsWithChildren<{
  document: ProjectDocument
  getLatestDocument: () => ProjectDocument
  cameraStore: CameraStore
  canvasArea: RefObject<HTMLDivElement | null>
  mobile: boolean
  exportOpen: boolean
  viewportGesturesEnabled: boolean
  zoomHost: HTMLDivElement | null
  modeHost: HTMLDivElement | null
  topOverlay: RefObject<HTMLElement | null>
  dock: RefObject<HTMLDivElement | null>
  inspectorPanel: RefObject<HTMLElement | null>
  selection: SelectionState
  resizeMode: PlacementResizeMode
  detailOpen: boolean
  arrivalRects: readonly ArrivalRingEntry[]
  arrivalToken: number
  onArrivalComplete: () => void
  onSelectionChange: (next: SelectionState) => void
  onModeChange: (mode: PlacementResizeMode) => void
  onToggleDetail: () => void
  onUngroupSelection: () => Promise<void>
  onOpenInspector: () => void
  onDeleteSelection: () => Promise<boolean>
  onCopy: () => void
  onPaste: () => Promise<void>
  onCommitScene: (changes: SceneCommitInput) => Promise<number | undefined>
  onSavePlacementBorder: (id: string, border: BorderStyle) => Promise<void>
  onPreviewPlacementBorderColor: (id: string, hex: string | undefined) => void
  onSaveGroupBorder: (groupId: string, border: BorderStyle) => Promise<void>
  onPreviewGroupBorderColor: (groupId: string, hex: string | undefined) => void
  onArrangeGroup: (groupId: string, direction: GroupLayoutDirection) => Promise<void>
  onSaveMemoBackgroundColor: (memoId: string, hex: string) => Promise<void>
  onPreviewMemoBackgroundColor: (memoId: string, hex: string | undefined) => void
  onStageSizeChange?: (size: Size) => void
}>

type SceneContentProps = {
  document: ProjectDocument
  previewStore: PreviewStore
  cameraStore: CameraStore
  assets: ReadonlyMap<string, Asset>
  bodies: ReadonlyMap<string, string>
  paint: CanvasPaint
  pixelRatio: number
  editingMemoId?: string
  selectedIds: ReadonlySet<string>
  onDblClickPlacement: () => void
  onEditMemo?: (memoId: string) => void
}

function isWheelZoom(event: WheelEvent, deltaMode: number): boolean {
  if (event.deltaY === 0) return false
  if (event.ctrlKey || event.metaKey) return true
  if (event.deltaX !== 0) return false
  if (deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return true
  return wheelPixelSteps.some((step) => (event.deltaY % step) === 0)
}

function scaled(current: Viewport, point: Point, factor: number): Viewport {
  return zoomTo(current, point, current.scale * factor)
}

function applyPreviewPlacement(placement: Placement, preview?: ScenePreview): Placement {
  const override = preview?.placements.get(placement.id)
  if (!override) return placement
  return {
    ...placement,
    x: override.x,
    y: override.y,
    width: override.width,
    height: override.height,
    crop: override.crop,
  }
}

function applyPreviewMemo(memoItem: Memo, preview?: ScenePreview): Memo {
  const override = preview?.memos.get(memoItem.id)
  if (!override) return memoItem
  return {
    ...memoItem,
    x: override.x,
    y: override.y,
    width: override.width,
    height: override.height,
  }
}

function resolveTrayTarget(
  document: ProjectDocument,
  selectedId: string | undefined,
  preview: ScenePreview | undefined,
): TrayTarget | undefined {
  if (!selectedId) return undefined
  const badgeOffset = badgeGap + badgeHeight

  const foundPlacement = document.placements.find(({ id }) => id === selectedId)
  if (foundPlacement) {
    const placement = applyPreviewPlacement(foundPlacement, preview)
    return {
      targetRect: {
        x: placement.x,
        y: placement.y,
        width: placement.width,
        height: placement.height,
      },
      targetTopBoundary: placement.y - badgeOffset,
      targetBottomBoundary: placement.y + placement.height,
    }
  }

  const foundGroup = (document.groups ?? []).find(({ id }) => id === selectedId)
  if (foundGroup) {
    const members = document.placements
      .filter((item) => item.groupId === foundGroup.id)
      .map((item) => applyPreviewPlacement(item, preview))
    const bounds = groupContentBounds(members)
    if (!bounds) return undefined
    const border = resolveBorderStyle(foundGroup.border)
    const groupBorderOutset = border.enabled ? border.width : 0
    const groupTopOuter = bounds.y - groupBorderOutset
    const groupBottomInner = bounds.y + bounds.height
    return {
      targetRect: bounds,
      targetTopBoundary: groupTopOuter - badgeOffset,
      targetBottomBoundary: groupBottomInner + groupBorderOutset,
    }
  }

  const foundMemo = document.memos.find(({ id }) => id === selectedId)
  if (foundMemo) {
    const memoItem = applyPreviewMemo(foundMemo, preview)
    const memoX = memoItem.x ?? 0
    const memoY = memoItem.y ?? 0
    return {
      targetRect: {
        x: memoX,
        y: memoY,
        width: memoItem.width,
        height: memoItem.height,
      },
      targetTopBoundary: memoY,
      targetBottomBoundary: memoY + memoItem.height,
    }
  }

  return undefined
}

function readHandleHit(stage: Konva.Stage | null, screenPoint: Point): HitTarget | undefined {
  const shape = stage?.getIntersection(screenPoint)
  if ((!shape) || (!shape.hasName("resize-handle"))) return undefined
  const handleId = shape.getAttr("handleId") as HitHandleKind | undefined
  const targetKind = shape.getAttr("targetKind") as SelectionTargetKind | undefined
  const targetId = shape.getAttr("targetId") as string | undefined
  const missingTarget = (!handleId) || (!targetKind)
  if (missingTarget || (!targetId)) return undefined
  return { kind: "handle", handle: handleId, targetKind, id: targetId }
}

const SceneContent = memo(function SceneContent({
  document,
  previewStore,
  cameraStore,
  assets,
  bodies,
  paint,
  pixelRatio,
  editingMemoId,
  selectedIds,
  onDblClickPlacement,
  onEditMemo,
}: SceneContentProps) {
  const subscribePreview = useCallback(
    (listener: () => void) => previewStore.subscribePreview(() => listener()).unsubscribe,
    [previewStore],
  )
  const preview = useSyncExternalStore(
    subscribePreview,
    previewStore.getPreview,
    previewStore.getPreview,
  )
  const cameraScale = useCameraScale(cameraStore)

  const effectivePlacements = useMemo(
    () => document.placements.map((placement) => applyPreviewPlacement(placement, preview)),
    [document.placements, preview],
  )
  const effectiveMemos = useMemo(
    () => document.memos.map((item) => applyPreviewMemo(item, preview)),
    [document.memos, preview],
  )
  const groups = useMemo<readonly ImageGroup[]>(() => document.groups ?? [], [document.groups])
  const placementById = useMemo(
    () => new Map(effectivePlacements.map((placement) => [placement.id, placement])),
    [effectivePlacements],
  )
  const groupById = useMemo(
    () => new Map(groups.map((group) => [group.id, group])),
    [groups],
  )
  const memoById = useMemo(
    () => new Map(effectiveMemos.map((item) => [item.id, item])),
    [effectiveMemos],
  )
  const sceneOrder = useMemo(
    () => buildSceneOrder(effectivePlacements, groups, effectiveMemos),
    [effectivePlacements, groups, effectiveMemos],
  )

  return (
    <>
      {sceneOrder.map((entry) => {
        if (entry.kind === "placement") {
          const placement = placementById.get(entry.id)
          if (!placement) return null
          const asset = assets.get(placement.assetId)
          if (!asset) return null
          return (
            <CanvasAsset
              key={`${placement.id}:${asset.id}`}
              asset={asset}
              placement={placement}
              paint={paint}
              cameraScale={cameraScale}
              pixelRatio={pixelRatio}
              onDblClick={onDblClickPlacement}
            />
          )
        }

        if (entry.kind === "group") {
          const group = groupById.get(entry.id)
          if (!group) return null
          const members = effectivePlacements
            .filter((placement) => placement.groupId === group.id)
            .sort((left, right) => left.zIndex - right.zIndex)
          return (
            <CanvasGroup
              key={group.id}
              group={group}
              members={members}
              assets={assets}
              paint={paint}
              cameraScale={cameraScale}
              pixelRatio={pixelRatio}
              onDblClickPlacement={onDblClickPlacement}
            />
          )
        }

        const item = memoById.get(entry.id)
        if (!item) return null
        return (
          <CanvasMemo
            key={item.id}
            memo={item}
            body={bodies.get(item.id) ?? ""}
            editing={editingMemoId === item.id}
            selected={selectedIds.has(item.id)}
            paint={paint}
            onEdit={onEditMemo}
          />
        )
      })}
    </>
  )
})

export function CanvasStage({
  document,
  getLatestDocument,
  cameraStore,
  canvasArea,
  mobile,
  exportOpen,
  viewportGesturesEnabled,
  zoomHost,
  modeHost,
  topOverlay,
  dock,
  inspectorPanel,
  selection,
  resizeMode,
  detailOpen,
  arrivalRects,
  arrivalToken,
  onArrivalComplete,
  onSelectionChange,
  onModeChange,
  onToggleDetail,
  onUngroupSelection,
  onOpenInspector,
  onDeleteSelection,
  onCopy,
  onPaste,
  onCommitScene,
  onSavePlacementBorder,
  onPreviewPlacementBorderColor,
  onSaveGroupBorder,
  onPreviewGroupBorderColor,
  onArrangeGroup,
  onSaveMemoBackgroundColor,
  onPreviewMemoBackgroundColor,
  onStageSizeChange,
  children,
}: CanvasStageProps) {
  const showSelection = (!mobile) || (!exportOpen)
  const cropping = resizeMode === "crop"
  const [previewStore] = useState(createPreviewStore)
  const stageRef = useRef<Konva.Stage>(null)
  const container = useRef<HTMLDivElement>(null)
  const memoInput = useRef<HTMLTextAreaElement>(null)
  const memoEditorHost = useRef<HTMLDivElement>(null)
  const trayHostRef = useRef<HTMLDivElement>(null)
  const containerBounds = useRef<BoundsTracker>(null)
  const stageBounds = useRef<BoundsTracker>(null)
  const topOverlayBounds = useRef<BoundsTracker>(null)
  const inspectorBounds = useRef<BoundsTracker>(null)
  const dockBounds = useRef<BoundsTracker>(null)
  const pinchRef = useRef<ReturnType<typeof listenForPinch>>(null)
  const spaceRef = useRef(false)
  const [hand, setHand] = useState(false)
  const [memoEditing, setMemoEditing] = useState<MemoEditing>()
  const [surface, setSurface] = useState<CanvasSurface>()
  const [pointerFocused, setPointerFocused] = useState(false)

  const getLatestDocumentRef = useRef(getLatestDocument)
  const selectionRef = useRef(selection)
  const memoEditingRef = useRef(memoEditing)
  const handRef = useRef(hand)
  const croppingRef = useRef(cropping)
  const gesturesRef = useRef(viewportGesturesEnabled)
  const trayContextRef = useRef<TrayContextState>({ enabled: false, selectedId: undefined })
  const surfaceRef = useRef<CanvasSurface | undefined>(surface)
  const detailOpenRef = useRef(detailOpen)

  useLayoutEffect(() => {
    getLatestDocumentRef.current = getLatestDocument
    selectionRef.current = selection
    memoEditingRef.current = memoEditing
    handRef.current = hand
    croppingRef.current = cropping
    gesturesRef.current = viewportGesturesEnabled
  })

  const pixelRatio = typeof window === "undefined" ? 1 : (window.devicePixelRatio || 1)
  const assets = useMemo(() => new Map(document.assets.map((asset) => [asset.id, asset])), [document.assets])
  const memosById = useMemo(() => new Map(document.memos.map((item) => [item.id, item])), [document.memos])

  const editingMemo = memoEditing ? memosById.get(memoEditing.id) : undefined
  const editingMemoRect = useMemo(() => {
    if (!editingMemo) return undefined
    return memoTextRect({
      x: editingMemo.x ?? 0,
      y: editingMemo.y ?? 0,
      width: editingMemo.width,
      height: editingMemo.height,
    })
  }, [editingMemo])

  const initialEditView = cameraStore.get()
  const memoOrigin = editingMemoRect ? (initialEditView.y + (editingMemoRect.y * initialEditView.scale)) : undefined
  const memoOffset = useMemoViewportOffset(
    container,
    memoInput,
    inspectorPanel,
    memoEditing?.viewport,
    memoOrigin,
    initialEditView.scale,
  )
  useEffect(() => {
    cameraStore.setViewportOffset(memoOffset)
    return () => {
      cameraStore.setViewportOffset(0)
    }
  }, [cameraStore, memoOffset])

  useEffect(() => {
    if (!editingMemoRect) return
    return cameraStore.bindOverlaySync((currentView) => {
      const host = memoEditorHost.current
      if (!host) return
      host.style.left = `${currentView.x + (editingMemoRect.x * currentView.scale)}px`
      host.style.top = `${currentView.y + (editingMemoRect.y * currentView.scale)}px`
      host.style.scale = `${currentView.scale}`
    }).unsubscribe
  }, [cameraStore, editingMemoRect])

  const updates = useMemoUpdates(document.memoUpdates, { except: editingMemo?.id })
  const bodies = useMemo(() => readMemoBodies(updates), [updates])

  const editMemo = useCallback((id: string) => {
    setMemoEditing({ id, viewport: mobile ? readMemoViewport() : undefined })
  }, [mobile])

  const commitDiff = useCallback((diff: SceneCommitDiff) => {
    const currentDoc = getLatestDocumentRef.current()
    const changes: SceneCommitInput = {}
    if (diff.groupResizes.length > 0) {
      changes.groupResizes = diff.groupResizes
    }
    if (diff.placementUpdates.length > 0) {
      changes.placements = diff.placementUpdates
    }
    if (diff.memoMoves.length > 0) {
      changes.memoMoves = diff.memoMoves
    }
    if (diff.memoResizes.length > 0) {
      changes.memoSizes = diff.memoResizes.map((resize) => {
        const currentMemo = currentDoc.memos.find((item) => item.id === resize.id)
        const nextX = (resize.dx !== 0) ? ((currentMemo?.x ?? 0) + resize.dx) : undefined
        const nextY = (resize.dy !== 0) ? ((currentMemo?.y ?? 0) + resize.dy) : undefined
        return {
          id: resize.id,
          width: resize.width,
          height: resize.height,
          ...(nextX !== undefined ? { x: nextX } : {}),
          ...(nextY !== undefined ? { y: nextY } : {}),
        }
      })
    }
    void onCommitScene(changes)
  }, [onCommitScene])

  const commitCrop = useCallback((placementId: string, change: PlacementGeometry) => {
    void onCommitScene({ placements: [{ id: placementId, change }] })
  }, [onCommitScene])

  const emitTapMemo = useCallback((memoId: string) => {
    if ((!croppingRef.current) && (!exportOpen)) editMemo(memoId)
  }, [editMemo, exportOpen])

  const callbacksRef = useRef({
    onSelectionChange,
    commitDiff,
    commitCrop,
    emitTapMemo,
  })
  useLayoutEffect(() => {
    callbacksRef.current = {
      onSelectionChange,
      commitDiff,
      commitCrop,
      emitTapMemo,
    }
  })

  const machine = useMemo(() => createInteractionMachine({
    getDocument: () => getLatestDocumentRef.current(),
    getSelection: () => selectionRef.current,
    isHandMode: () => handRef.current || spaceRef.current,
    isCropMode: () => croppingRef.current,
    isGesturesEnabled: () => gesturesRef.current,
    onSelectionChange: (next) => callbacksRef.current.onSelectionChange(next),
    onMarqueeChange: (rect) => previewStore.setMarquee(rect),
    onPreviewChange: (next) => previewStore.setPreview(next),
    onCommitMove: (diff) => callbacksRef.current.commitDiff(diff),
    onCommitResize: (diff) => callbacksRef.current.commitDiff(diff),
    onCommitCrop: (placementId, change) => callbacksRef.current.commitCrop(placementId, change),
    onCameraPan: (dx, dy) => {
      cameraStore.update((current) => ({ ...current, x: current.x + dx, y: current.y + dy }))
    },
    onCameraPinch: (centerPoint, factor, panDx, panDy) => {
      cameraStore.update((current) => {
        const zoomed = scaled(current, centerPoint, factor)
        return { ...zoomed, x: zoomed.x + panDx, y: zoomed.y + panDy }
      })
    },
    onCancelRestore: () => {
      previewStore.setPreview(undefined)
      previewStore.setMarquee(undefined)
    },
    onTapMemo: (memoId) => callbacksRef.current.emitTapMemo(memoId),
  }), [cameraStore, previewStore])

  useEffect(() => () => machine.dispose(), [machine])

  const onWheelEvent = useEffectEvent((event: WheelEvent) => {
    if (!viewportGesturesEnabled) return
    const browserZoom = event.ctrlKey || event.metaKey
    if (browserZoom && pinchRef.current?.active) return
    const { deltaMode } = event
    const unit = wheelUnitInPixels(deltaMode, () => stageRef.current?.height() ?? 1)
    if (!isWheelZoom(event, deltaMode)) {
      cameraStore.update((current) => ({
        ...current,
        x: current.x - (event.deltaX * unit),
        y: current.y - (event.deltaY * unit),
      }))
      return
    }
    const rect = stageBounds.current?.read()
    const point: Point = rect
      ? { x: event.clientX - rect.left, y: event.clientY - rect.top }
      : (stageRef.current?.getPointerPosition() ?? { x: 0, y: 0 })
    const factor = Math.exp((-event.deltaY * unit) * wheelRate)
    cameraStore.update((current) => scaled(current, point, factor))
  })

  useEffect(() => {
    if (exportOpen) return
    const handleBlur = () => {
      spaceRef.current = false
      machine.cancelAll()
    }
    const handleVisibility = () => {
      if (window.document.visibilityState === "hidden") {
        spaceRef.current = false
        machine.cancelAll()
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.code !== "Space") || event.defaultPrevented) return
      if (event.target !== window.document.body) return
      spaceRef.current = true
    }
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") spaceRef.current = false
    }
    window.addEventListener("blur", handleBlur)
    window.document.addEventListener("visibilitychange", handleVisibility)
    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("keyup", handleKeyUp)
    return () => {
      spaceRef.current = false
      window.removeEventListener("blur", handleBlur)
      window.document.removeEventListener("visibilitychange", handleVisibility)
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("keyup", handleKeyUp)
    }
  }, [exportOpen, machine])

  useEffect(() => {
    const stageNode = stageRef.current
    if ((!surface) || (!stageNode)) return
    const stageElement = stageNode.container()
    const bounds = trackBounds(stageElement)
    stageBounds.current = bounds
    const pinch = listenForPinch(
      stageElement,
      (factor, event, readBounds) => {
        if (!gesturesRef.current) return
        const rect = readBounds()
        const x = (("clientX" in event) && (typeof event.clientX === "number"))
          ? (event.clientX - rect.left)
          : (rect.width / 2)
        const y = (("clientY" in event) && (typeof event.clientY === "number"))
          ? (event.clientY - rect.top)
          : (rect.height / 2)
        cameraStore.update((current) => scaled(current, { x, y }, factor))
      },
      stageBounds.current.read,
    )
    const wheel = listenForBrowserZoomWheel(stageElement, (event) => onWheelEvent(event))
    pinchRef.current = pinch
    return () => {
      pinchRef.current = null
      pinch.unsubscribe()
      wheel.unsubscribe()
      bounds.unsubscribe()
      stageBounds.current = null
    }
  }, [cameraStore, surface])

  const readTrayObstacles = useCallback((): TrayObstacles | undefined => {
    const trackedStageRect = containerBounds.current?.read() ?? stageBounds.current?.read()
    const fallbackStageRect = container.current ? readElementOffsetRect(container.current) : undefined
    const stageRect = trackedStageRect ?? fallbackStageRect
    if (!stageRect) return undefined

    const topRect = topOverlayBounds.current?.read()
      ?? (topOverlay.current ? readElementOffsetRect(topOverlay.current) : undefined)
    const topBarBottom = (topRect && (topRect.height > 0))
      ? (topRect.bottom - stageRect.top)
      : undefined

    const dockRect = dockBounds.current?.read()
      ?? (dock.current ? readElementOffsetRect(dock.current) : undefined)
    const bottomDockTop = (dockRect && (dockRect.height > 0))
      ? (dockRect.top - stageRect.top)
      : undefined

    let inspectorRect: DOMRect | undefined
    if (detailOpenRef.current) {
      const trackedInspector = inspectorBounds.current?.read()
      inspectorRect = trackedInspector ?? (inspectorPanel.current ? readElementOffsetRect(inspectorPanel.current) : undefined)
    }
    const rightPanelLeft = (inspectorRect && (inspectorRect.width > 0))
      ? (inspectorRect.left - stageRect.left)
      : undefined

    return {
      topBarBottom,
      bottomDockTop,
      rightPanelLeft,
    }
  }, [dock, inspectorPanel, topOverlay])

  const positionTrayHost = useCallback((view: Viewport) => {
    const host = trayHostRef.current
    const trayContext = trayContextRef.current
    if ((!host) || (!trayContext.enabled)) return
    const target = resolveTrayTarget(
      getLatestDocumentRef.current(),
      trayContext.selectedId,
      previewStore.getPreview(),
    )
    if (!target) return
    const fallbackStageSize = container.current
      ? { width: container.current.offsetWidth, height: container.current.offsetHeight }
      : undefined
    const stageSize = surfaceRef.current?.size ?? fallbackStageSize
    if (!stageSize) return
    const hasStageSize = (stageSize.width > 0) && (stageSize.height > 0)
    if (!hasStageSize) return
    const trayWidth = host.offsetWidth
    const trayHeight = host.offsetHeight
    const hasTraySize = (trayWidth > 0) && (trayHeight > 0)
    if (!hasTraySize) return
    const position = computeObjectTrayPosition({
      targetRect: target.targetRect,
      targetTopBoundary: target.targetTopBoundary,
      targetBottomBoundary: target.targetBottomBoundary,
      view,
      stageSize,
      traySize: { width: trayWidth, height: trayHeight },
      obstacles: readTrayObstacles(),
    })
    const nextLeft = `${position.left}px`
    const nextTop = `${position.top}px`
    if (host.style.left !== nextLeft) host.style.left = nextLeft
    if (host.style.top !== nextTop) host.style.top = nextTop
    if (host.dataset.positioned !== "true") host.dataset.positioned = "true"
  }, [previewStore, readTrayObstacles])

  useEffect(() => {
    const handleBoundsChange = () => {
      if ((!mobile) && (!exportOpen)) positionTrayHost(cameraStore.getEffectiveView())
    }
    const trackers: [RefObject<BoundsTracker | null>, HTMLElement | null][] = [
      [containerBounds, container.current],
      [topOverlayBounds, topOverlay.current],
      [inspectorBounds, exportOpen ? null : inspectorPanel.current],
      [dockBounds, dock.current],
    ]
    for (const [ref, element] of trackers) {
      ref.current = element ? createElementBoundsTracker(element, handleBoundsChange) : null
    }
    handleBoundsChange()
    return () => {
      for (const [ref] of trackers) {
        ref.current?.unsubscribe()
        ref.current = null
      }
    }
  }, [cameraStore, dock, exportOpen, inspectorPanel, mobile, positionTrayHost, topOverlay])

  useEffect(() => {
    const canvas = container.current
    if (!canvas) return
    const paint = readCanvasPaint(canvas)
    const { unsubscribe } = observeSize(canvas, (entry) => {
      const nextSize = { width: entry.contentRect.width, height: entry.contentRect.height }
      setSurface({ size: nextSize, paint })
      onStageSizeChange?.(nextSize)
    })
    return unsubscribe
  }, [onStageSizeChange])

  const bindContentLayer = useCallback((layer: Konva.Layer | null) => {
    if (!layer) return
    return observePhotoPaint(layer).unsubscribe
  }, [])

  const bindLayerRoot = useCallback((node: Konva.Group | null) => {
    return cameraStore.bindLayerRoot(node).unsubscribe
  }, [cameraStore])

  const readLocalPoint = useCallback((event: { clientX: number; clientY: number }): Point => {
    const rect = stageBounds.current?.read() ?? containerBounds.current?.read()
    return {
      x: event.clientX - (rect?.left ?? 0),
      y: event.clientY - (rect?.top ?? 0),
    }
  }, [])

  const zoom = useCallback((inward: boolean) => {
    if (!gesturesRef.current) return
    const stageNode = stageRef.current
    if (!stageNode) return
    const centerPoint = { x: stageNode.width() / 2, y: stageNode.height() / 2 }
    const factor = inward ? zoomStep : (1 / zoomStep)
    cameraStore.update((current) => zoomTo(current, centerPoint, current.scale * factor))
  }, [cameraStore])

  const fitVisibleCanvas = useCallback(() => {
    if (!gesturesRef.current) return
    const content = computeSceneContentBounds(getLatestDocumentRef.current())
    const emptyContent = (!content) || ((!content.width) || (!content.height))
    if (emptyContent) {
      cameraStore.set(initialViewport)
      return
    }
    const canvasRect = containerBounds.current?.read()
    const overlayRect = topOverlayBounds.current?.read()
    if ((!canvasRect) || (!overlayRect)) return
    let left = canvasRect.left
    let right = canvasRect.right
    let top = Math.max(canvasRect.top, overlayRect.bottom)
    let bottom = canvasRect.bottom
    const visible = window.visualViewport
    if (visible && (visible.scale > 1)) {
      left = Math.max(left, visible.offsetLeft)
      right = Math.min(right, visible.offsetLeft + visible.width)
      top = Math.max(top, visible.offsetTop)
      bottom = Math.min(bottom, visible.offsetTop + visible.height)
    }
    const inspector = inspectorPanel.current
    const panel = inspector?.dataset.open === "true" ? inspectorBounds.current?.read() : undefined
    const dockRect = (mobile && panel) ? undefined : dockBounds.current?.read()
    if (dockRect?.height && (dockRect.bottom > top)) bottom = Math.min(bottom, dockRect.top)
    if ((right <= left) || (bottom <= top)) return
    const nextView = fitViewport(
      content,
      { x: left - canvasRect.left, y: top - canvasRect.top, width: right - left, height: bottom - top },
      panel && { x: panel.left - canvasRect.left, y: panel.top - canvasRect.top, width: panel.width, height: panel.height },
    )
    cameraStore.set(nextView)
  }, [cameraStore, inspectorPanel, mobile])

  const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const macContextClick = ((event.button === 0) && event.ctrlKey) && isMacPlatform()
    if (macContextClick) return
    setPointerFocused(true)
    const activeMemoId = memoEditingRef.current?.id
    const insideMemoEditor = (event.target instanceof Node) && Boolean(memoEditorHost.current?.contains(event.target))
    if ((activeMemoId !== undefined) && (!insideMemoEditor)) {
      const activeTextarea = memoInput.current
      const textareaFocused = (activeTextarea !== null) && (activeTextarea.ownerDocument.activeElement === activeTextarea)
      if (textareaFocused) {
        activeTextarea.blur()
        queueMicrotask(() => {
          setMemoEditing((current) => (current?.id === activeMemoId ? undefined : current))
        })
      } else {
        setMemoEditing(undefined)
      }
    }
    event.currentTarget.focus({ preventScroll: true })
    if (event.currentTarget.setPointerCapture) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const screen = readLocalPoint(event)
    const world = cameraStore.screenToWorld(screen)
    const handleHit = readHandleHit(stageRef.current, screen)
    const hit = handleHit ?? hitTestWorldPoint(getLatestDocumentRef.current(), world, selectionRef.current.ids)
    machine.pointerDown({
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      button: event.button,
      screen,
      world,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
      hit,
    })
  }, [cameraStore, machine, readLocalPoint])

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const screen = readLocalPoint(event)
    const world = cameraStore.screenToWorld(screen)
    machine.pointerMove({
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      button: event.button,
      screen,
      world,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
    })
  }, [cameraStore, machine, readLocalPoint])

  const handlePointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const screen = readLocalPoint(event)
    const world = cameraStore.screenToWorld(screen)
    machine.pointerUp({
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      button: event.button,
      screen,
      world,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
    })
  }, [cameraStore, machine, readLocalPoint])

  const handlePointerCancel = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    machine.pointerCancel(event.pointerId)
  }, [machine])

  const handleLostPointerCapture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    machine.lostPointerCapture(event.pointerId)
  }, [machine])

  const handleDoubleClick = useCallback((event: { clientX: number; clientY: number }) => {
    const blocked = (handRef.current || croppingRef.current) || exportOpen
    if (blocked) return
    const screen = readLocalPoint(event)
    const world = cameraStore.screenToWorld(screen)
    const hit = hitTestWorldPoint(getLatestDocumentRef.current(), world, selectionRef.current.ids)
    if (!hit) return
    if (hit.kind === "memo") {
      onSelectionChange(selectSingle(hit.id))
      editMemo(hit.id)
      return
    }
    if ((hit.kind === "placement") || (hit.kind === "group")) {
      onSelectionChange(selectSingle(hit.id))
      onOpenInspector()
    }
  }, [cameraStore, editMemo, exportOpen, onOpenInspector, onSelectionChange, readLocalPoint])

  const handleNudge = useCallback((dx: number, dy: number) => {
    const selectedIds = selectionRef.current.ids
    if (selectedIds.size === 0) return
    const currentDoc = getLatestDocumentRef.current()
    const groups = currentDoc.groups ?? []
    const placements: { id: string; change: PlacementGeometry }[] = []
    const movedPlacementIds = new Set<string>()
    for (const group of groups) {
      if (!selectedIds.has(group.id)) continue
      for (const placement of currentDoc.placements) {
        const alreadyMoved = movedPlacementIds.has(placement.id)
        if ((placement.groupId !== group.id) || alreadyMoved) continue
        movedPlacementIds.add(placement.id)
        placements.push({
          id: placement.id,
          change: { kind: "position", x: placement.x + dx, y: placement.y + dy },
        })
      }
    }
    for (const placement of currentDoc.placements) {
      const alreadyMoved = movedPlacementIds.has(placement.id)
      if ((!selectedIds.has(placement.id)) || alreadyMoved) continue
      movedPlacementIds.add(placement.id)
      placements.push({
        id: placement.id,
        change: { kind: "position", x: placement.x + dx, y: placement.y + dy },
      })
    }
    const memoMoves: { id: string; x: number; y: number }[] = []
    for (const item of currentDoc.memos) {
      if (!selectedIds.has(item.id)) continue
      memoMoves.push({ id: item.id, x: (item.x ?? 0) + dx, y: (item.y ?? 0) + dy })
    }
    const changes: SceneCommitInput = {}
    if (placements.length > 0) changes.placements = placements
    if (memoMoves.length > 0) changes.memoMoves = memoMoves
    void onCommitScene(changes)
  }, [onCommitScene])

  const handleResizePlacement = useCallback((placementId: string, change: PlacementGeometry) => {
    void onCommitScene({ placements: [{ id: placementId, change }] })
  }, [onCommitScene])

  const handleResizeMemo = useCallback((memoId: string, size: ChangedSize & { dx?: number; dy?: number }) => {
    const currentDoc = getLatestDocumentRef.current()
    const currentMemo = currentDoc.memos.find((item) => item.id === memoId)
    if (!currentMemo) return
    const width = size.width ?? currentMemo.width
    const height = size.height ?? currentMemo.height
    const hasDx = (size.dx !== undefined) && (size.dx !== 0)
    const hasDy = (size.dy !== undefined) && (size.dy !== 0)
    const nextX = hasDx ? ((currentMemo.x ?? 0) + (size.dx ?? 0)) : undefined
    const nextY = hasDy ? ((currentMemo.y ?? 0) + (size.dy ?? 0)) : undefined
    void onCommitScene({
      memoSizes: [{
        id: memoId,
        width,
        height,
        ...(nextX !== undefined ? { x: nextX } : {}),
        ...(nextY !== undefined ? { y: nextY } : {}),
      }],
    })
  }, [onCommitScene])

  const handleDblClickPlacement = useCallback(() => {
    if (handRef.current || croppingRef.current) return
    onOpenInspector()
  }, [onOpenInspector])

  const activeSelection = showSelection ? selection : emptySelection
  const currentView = cameraStore.get()
  const singleSelectedId = activeSelection.ids.size === 1 ? activeSelection.primaryId : undefined
  const singlePlacement = useMemo(() => {
    if (!singleSelectedId) return undefined
    return document.placements.find(({ id }) => id === singleSelectedId)
  }, [document.placements, singleSelectedId])
  const singleGroup = useMemo(() => {
    if (!singleSelectedId) return undefined
    return (document.groups ?? []).find(({ id }) => id === singleSelectedId)
  }, [document.groups, singleSelectedId])
  const singleMemo = useMemo(() => {
    if (!singleSelectedId) return undefined
    return document.memos.find(({ id }) => id === singleSelectedId)
  }, [document.memos, singleSelectedId])

  const groupHasMembers = useMemo(() => {
    if (!singleGroup) return false
    return document.placements.some((item) => item.groupId === singleGroup.id)
  }, [document.placements, singleGroup])

  const trayHidden = (mobile || exportOpen) || (Boolean(editingMemo) || hand)
  const hasSingleTarget = Boolean(singlePlacement || singleMemo) || groupHasMembers
  const hasTray = (!trayHidden) && hasSingleTarget

  useLayoutEffect(() => {
    trayContextRef.current = { enabled: hasTray, selectedId: singleSelectedId }
    surfaceRef.current = surface
    detailOpenRef.current = detailOpen
    if (hasTray) positionTrayHost(cameraStore.getEffectiveView())
  }, [cameraStore, detailOpen, document, hasTray, positionTrayHost, singleSelectedId, surface])

  useLayoutEffect(() => {
    if (!hasTray) return
    const host = trayHostRef.current
    if (!host) return
    const syncPosition = () => {
      positionTrayHost(cameraStore.getEffectiveView())
    }
    const sizeSubscription = observeSize(host, syncPosition)
    const cameraSubscription = cameraStore.bindOverlaySync(positionTrayHost)
    const previewSubscription = previewStore.subscribePreview(syncPosition)
    return () => {
      sizeSubscription.unsubscribe()
      cameraSubscription.unsubscribe()
      previewSubscription.unsubscribe()
    }
  }, [cameraStore, hasTray, positionTrayHost, previewStore])

  return (
    <div ref={container} className="editor-canvas" aria-label="캔버스" role="region">
      {modeHost && createPortal(
        <CanvasMode hand={hand} onChange={setHand} />,
        modeHost,
      )}
      {zoomHost && createPortal(
        mobile ? <CanvasFit onPress={fitVisibleCanvas} /> : (
          <CanvasZoom cameraStore={cameraStore} onZoom={zoom}>
            <CanvasFit onPress={fitVisibleCanvas} />
          </CanvasZoom>
        ),
        zoomHost,
      )}
      {surface && (
        <div
          ref={canvasArea}
          className="editor-stage"
          tabIndex={0}
          aria-label="캔버스 작업 영역"
          data-pointer-focused={pointerFocused || undefined}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onLostPointerCapture={handleLostPointerCapture}
          onDoubleClick={handleDoubleClick}
          onBlur={() => {
            setPointerFocused(false)
            spaceRef.current = false
          }}
          onKeyDown={(event) => {
            if ((event.target === event.currentTarget) && (event.code === "Space")) {
              spaceRef.current = true
              return
            }
            if (event.target !== event.currentTarget) return
            handleCanvasStageKeyDown(event, {
              disabled: exportOpen,
              onDeleteSelection: () => { void onDeleteSelection() },
              onCopy,
              onPaste: () => { void onPaste() },
              onNudge: handleNudge,
              onCancel: () => machine.cancelAll(),
            })
          }}
          onKeyUp={(event) => {
            if (event.code === "Space") spaceRef.current = false
          }}
        >
          <Stage ref={stageRef} width={surface.size.width} height={surface.size.height}>
            <Layer ref={bindContentLayer}>
              <Group ref={bindLayerRoot}>
                <SceneContent
                  document={document}
                  previewStore={previewStore}
                  cameraStore={cameraStore}
                  assets={assets}
                  bodies={bodies}
                  paint={surface.paint}
                  pixelRatio={pixelRatio}
                  editingMemoId={editingMemo?.id}
                  selectedIds={activeSelection.ids}
                  onDblClickPlacement={handleDblClickPlacement}
                  onEditMemo={(!hand && !cropping) ? editMemo : undefined}
                />
              </Group>
            </Layer>
            <InteractionLayer
              bindRoot={bindLayerRoot}
              cameraStore={cameraStore}
              previewStore={previewStore}
              document={document}
              selection={activeSelection}
              paint={surface.paint}
              mobile={mobile}
              cropMode={cropping}
              showHandles={(!hand) && showSelection}
            />
            <OverlayLayer
              bindRoot={bindLayerRoot}
              cameraStore={cameraStore}
              arrivalRects={arrivalRects}
              arrivalToken={arrivalToken}
              ringColor={surface.paint.arrivalRing}
              onComplete={onArrivalComplete}
            />
          </Stage>
        </div>
      )}
      {(!exportOpen) && (!hand) && (
        <CanvasKeys
          document={document}
          selection={activeSelection}
          mode={resizeMode}
          view={currentView}
          onNudge={handleNudge}
          onCopy={onCopy}
          onPaste={() => { void onPaste() }}
          onDeleteSelection={() => { void onDeleteSelection() }}
          onEditMemo={(!cropping && !editingMemo) ? editMemo : undefined}
          onResizePlacement={handleResizePlacement}
          onResizeMemo={handleResizeMemo}
        />
      )}
      {editingMemo && editingMemoRect && (
        <div
          ref={memoEditorHost}
          className="canvas-memo-editor"
          style={{
            left: currentView.x + (editingMemoRect.x * currentView.scale),
            top: (currentView.y + memoOffset) + (editingMemoRect.y * currentView.scale),
            width: editingMemoRect.width,
            height: editingMemoRect.height,
            scale: currentView.scale,
          }}
        >
          <MemoField
            ref={memoInput}
            key={editingMemo.id}
            memoId={editingMemo.id}
            fontSize={editingMemo.fontSize}
            backgroundColor={editingMemo.backgroundColor}
            savedUpdates={document.memoUpdates}
            onClose={() => {
              setMemoEditing(undefined)
              canvasArea.current?.focus({ preventScroll: true })
            }}
          />
        </div>
      )}
      {hasTray && (
        <div
          ref={trayHostRef}
          className="canvas-object-tray-host"
        >
          {singlePlacement && (
            <ImageTray
              placement={singlePlacement}
              mode={resizeMode}
              detailOpen={detailOpen}
              onModeChange={onModeChange}
              onSaveBorder={(border) => onSavePlacementBorder(singlePlacement.id, border)}
              onPreviewColor={(hex) => onPreviewPlacementBorderColor(singlePlacement.id, hex)}
              onCopy={onCopy}
              onToggleDetail={onToggleDetail}
            />
          )}
          {singleGroup && groupHasMembers && (
            <GroupTray
              group={singleGroup}
              detailOpen={detailOpen}
              onArrange={(direction) => onArrangeGroup(singleGroup.id, direction)}
              onSaveBorder={(border) => onSaveGroupBorder(singleGroup.id, border)}
              onPreviewColor={(hex) => onPreviewGroupBorderColor(singleGroup.id, hex)}
              onCopy={onCopy}
              onUngroup={onUngroupSelection}
              onToggleDetail={onToggleDetail}
            />
          )}
          {singleMemo && (
            <MemoTray
              memo={singleMemo}
              detailOpen={detailOpen}
              onEdit={() => editMemo(singleMemo.id)}
              onSaveBackgroundColor={(hex) => onSaveMemoBackgroundColor(singleMemo.id, hex)}
              onPreviewColor={(hex) => onPreviewMemoBackgroundColor(singleMemo.id, hex)}
              onCopy={onCopy}
              onToggleDetail={onToggleDetail}
            />
          )}
        </div>
      )}
      {children}
    </div>
  )
}
