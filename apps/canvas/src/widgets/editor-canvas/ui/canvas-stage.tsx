import type Konva from "konva"
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PropsWithChildren, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Group, Layer, Stage } from "react-konva"

import { attachedMemoRect, memoTextRect, readMemoBodies, type Asset, type Memo, type PlacementResizeMode, type ProjectDocument, type Size } from "@/entities/project"
import { GeometryRevision, MemoField, useMemoUpdates } from "@/features/edit-project"
import { trackBounds } from "@/shared/input"
import { observeSize } from "@/shared/observe"

import type { Selection } from "../model/selection"
import { createSceneLayers } from "../model/scene-layers"
import { readMemoViewport, useMemoViewportOffset } from "../model/use-memo-viewport"
import { useViewport } from "../model/use-viewport"
import type { Viewport } from "../model/viewport"
import { CanvasAsset, CanvasAssetContext } from "./canvas-asset"
import { CanvasKeys } from "./canvas-keys"
import { readCanvasPaint, type CanvasPaint } from "./canvas-paint"
import { CanvasFit, CanvasMode, CanvasZoom } from "./canvas-tools"
import { HandleScale } from "./resize-handle"

type CanvasSurface = { size: Size; paint: CanvasPaint }
type MemoEditing = { id: string; viewport: ReturnType<typeof readMemoViewport> }
type BoundsTracker = ReturnType<typeof trackBounds>

type CanvasStageProps = {
  document: ProjectDocument
  canvasArea: RefObject<HTMLDivElement | null>
  mobile: boolean
  exportOpen: boolean
  viewportGesturesEnabled: boolean
  zoomHost: HTMLDivElement | null
  modeHost: HTMLDivElement | null
  topOverlay: RefObject<HTMLElement | null>
  dock: RefObject<HTMLDivElement | null>
  inspectorPanel: RefObject<HTMLElement | null>
  selected?: Selection
  resizeMode: PlacementResizeMode
  onSelect: (target: Selection | undefined) => void
  onDeletePlacement: () => Promise<boolean>
}

type CanvasObjectsProps = {
  placements: ProjectDocument["placements"]
  assets: ReadonlyMap<string, Asset>
  memos: ReadonlyMap<string, Memo>
  bodies: ReadonlyMap<string, string>
  paint: CanvasPaint
  editingMemoId?: string
  selected?: Selection
  resizeMode: PlacementResizeMode
  mobile: boolean
  movable: boolean
  dragCancelled: () => boolean
  onEditMemo?: (id: string) => void
}

type CanvasLayersProps = PropsWithChildren<{
  view: Viewport
  selected?: Selection
  singleLayer: boolean
  placements: ProjectDocument["placements"]
  assets: ReadonlyMap<string, Asset>
}>

function CanvasLayers({ view, selected, singleLayer, placements, assets, children }: CanvasLayersProps) {
  const scene = useRef<Konva.Group>(null)
  const layers = useRef<ReturnType<typeof createSceneLayers>>(null)

  useLayoutEffect(() => {
    if (!scene.current) return
    const current = createSceneLayers(scene.current)
    layers.current = current
    return () => current.dispose()
  }, [])

  useLayoutEffect(() => {
    layers.current?.arrange(selected, singleLayer)
  }, [selected, singleLayer, placements, assets])

  const { x, y, scale } = view
  useLayoutEffect(() => {
    layers.current?.updateView({ x, y, scale })
  }, [x, y, scale])

  return <Layer>
    <Group ref={scene} x={x} y={y} scaleX={scale} scaleY={scale}>{children}</Group>
  </Layer>
}

const CanvasObjects = memo(function CanvasObjects({
  placements, assets, memos, bodies, paint, editingMemoId, selected,
  resizeMode, mobile, movable, dragCancelled, onEditMemo,
}: CanvasObjectsProps) {
  const options = useMemo(() => ({
    paint, mobile, movable, dragCancelled, onEditMemo,
  }), [paint, mobile, movable, dragCancelled, onEditMemo])
  return (
    <CanvasAssetContext value={options}>
      {placements.map((placement) => {
        const asset = assets.get(placement.assetId)
        if (!asset) return null
        const note = memos.get(placement.id)
        const isSelected = selected === placement.id
        return <Group key={`${placement.id}:${asset.id}`} placementId={placement.id}>
          <CanvasAsset
            asset={asset}
            placement={placement}
            memo={note}
            memoBody={note && note.id !== editingMemoId ? bodies.get(note.id) ?? "" : undefined}
            selected={isSelected}
            resizeMode={isSelected ? resizeMode : undefined}
          />
        </Group>
      })}
    </CanvasAssetContext>
  )
})

export function CanvasStage({ document, canvasArea, mobile, exportOpen, viewportGesturesEnabled, zoomHost, modeHost, topOverlay, dock, inspectorPanel, selected, resizeMode, onSelect, onDeletePlacement, children }: PropsWithChildren<CanvasStageProps>) {
  const showSelection = !mobile || !exportOpen
  const cropping = resizeMode === "crop"
  const container = useRef<HTMLDivElement>(null)
  const memoInput = useRef<HTMLTextAreaElement>(null)
  const containerBounds = useRef<BoundsTracker>(null)
  const topOverlayBounds = useRef<BoundsTracker>(null)
  const inspectorBounds = useRef<BoundsTracker>(null)
  const dockBounds = useRef<BoundsTracker>(null)
  const [memoEditing, setMemoEditing] = useState<MemoEditing>()
  const [surface, setSurface] = useState<CanvasSurface>()
  const [pointerFocused, setPointerFocused] = useState(false)
  const editMemo = useCallback((id: string) => {
    setMemoEditing({ id, viewport: mobile ? readMemoViewport() : undefined })
  }, [mobile])
  const tapMemo = mobile && !cropping && !exportOpen ? editMemo : undefined
  const viewport = useViewport(selected, onSelect, surface !== undefined, !exportOpen, tapMemo, viewportGesturesEnabled)
  const assets = useMemo(() => new Map(document.assets.map((asset) => [asset.id, asset])), [document.assets])
  const memos = useMemo(
    () => new Map(
      document.memos
        .filter((memo): memo is Memo & { placementId: string } => !memo.hidden && memo.placementId !== undefined)
        .map((memo) => [memo.placementId, memo]),
    ),
    [document.memos],
  )
  const currentPlacement = document.placements.find(({ id }) => id === selected)
  const currentAsset = currentPlacement && assets.get(currentPlacement.assetId)
  const currentMemo = selected ? memos.get(selected) : undefined
  const editingMemo = currentMemo?.id === memoEditing?.id ? currentMemo : undefined
  const memoRect = currentPlacement && editingMemo ? memoTextRect(attachedMemoRect(currentPlacement, editingMemo)) : undefined
  const { y, scale } = viewport.view
  const memoOrigin = memoRect ? y + (memoRect.y * scale) : undefined
  const memoOffset = useMemoViewportOffset(container, memoInput, inspectorPanel, memoEditing?.viewport, memoOrigin, scale)
  const view = { ...viewport.view, y: y + memoOffset }
  const updates = useMemoUpdates(document.memoUpdates, { except: editingMemo?.id })
  const bodies = useMemo(() => readMemoBodies(updates), [updates])

  const { fit } = viewport
  const fitVisibleCanvas = useCallback(() => {
    fit(() => {
      const canvas = containerBounds.current?.read()
      const overlay = topOverlayBounds.current?.read()
      if (!canvas || !overlay) return undefined
      let left = canvas.left
      let right = canvas.right
      let top = Math.max(canvas.top, overlay.bottom)
      let bottom = canvas.bottom
      const visible = window.visualViewport
      if (visible && visible.scale > 1) {
        left = Math.max(left, visible.offsetLeft)
        right = Math.min(right, visible.offsetLeft + visible.width)
        top = Math.max(top, visible.offsetTop)
        bottom = Math.min(bottom, visible.offsetTop + visible.height)
      }
      const inspector = inspectorPanel.current
      const panel = inspector?.dataset.open === "true" ? inspectorBounds.current?.read() : undefined
      const dockRect = mobile && panel ? undefined : dockBounds.current?.read()
      if (dockRect?.height && dockRect.bottom > top) bottom = Math.min(bottom, dockRect.top)
      if (right <= left || bottom <= top) return undefined
      return {
        area: { x: left - canvas.left, y: top - canvas.top, width: right - left, height: bottom - top },
        panel: panel && { x: panel.left - canvas.left, y: panel.top - canvas.top, width: panel.width, height: panel.height },
      }
    })
  }, [fit, inspectorPanel, mobile])

  useEffect(() => {
    const trackers: [RefObject<BoundsTracker | null>, HTMLElement | null][] = [
      [containerBounds, container.current],
      [topOverlayBounds, topOverlay.current],
      [inspectorBounds, inspectorPanel.current],
      [dockBounds, dock.current],
    ]
    for (const [ref, element] of trackers) {
      ref.current = element ? trackBounds(element) : null
    }
    return () => {
      for (const [ref] of trackers) {
        ref.current?.unsubscribe()
        ref.current = null
      }
    }
  }, [topOverlay, inspectorPanel, dock])

  useEffect(() => {
    const canvas = container.current
    if (!canvas) return
    const paint = readCanvasPaint(canvas)
    const { unsubscribe } = observeSize(canvas, (entry) => {
      const { width, height } = entry.contentRect
      setSurface({ size: { width, height }, paint })
    })
    return unsubscribe
  }, [])

  return (
    <div ref={container} className="editor-canvas" aria-label="캔버스" role="region">
      {modeHost && createPortal(
        <CanvasMode hand={viewport.hand} onChange={viewport.setHand} />,
        modeHost,
      )}
      {zoomHost && createPortal(
        mobile ? <CanvasFit onPress={fitVisibleCanvas} /> : (
          <CanvasZoom scale={viewport.view.scale} onZoom={viewport.zoom}>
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
          onPointerDownCapture={(event) => {
            setPointerFocused(true)
            setMemoEditing(undefined)
            event.currentTarget.focus({ preventScroll: true })
            viewport.down(event)
          }}
          onPointerMoveCapture={viewport.move}
          onPointerUpCapture={viewport.end}
          onPointerCancelCapture={viewport.end}
          onLostPointerCapture={viewport.end}
          onBlur={() => {
            setPointerFocused(false)
            viewport.setSpace(false)
          }}
          onKeyDown={(event) => {
            if (event.target === event.currentTarget && event.code === "Space") viewport.setSpace(true)
            if (event.target !== event.currentTarget) return
            if (mobile) return
            if (exportOpen) return
            if (event.key !== "Delete") return
            if (event.repeat) return
            if (event.nativeEvent.isComposing) return
            if (event.altKey) return
            if (event.ctrlKey) return
            if (event.metaKey) return
            if (event.shiftKey) return
            if (event.currentTarget.ownerDocument.activeElement !== event.currentTarget) return
            void onDeletePlacement()
          }}
          onKeyUp={(event) => {
            if (event.code === "Space") viewport.setSpace(false)
          }}
        >
          <Stage ref={viewport.stage} width={surface.size.width} height={surface.size.height}>
            <CanvasLayers view={view} selected={selected} singleLayer={cropping}
              placements={document.placements} assets={assets}>
                <HandleScale scale={view.scale}>
                  <GeometryRevision revision={document.project.revision}>
                    <CanvasObjects placements={document.placements} assets={assets} memos={memos} bodies={bodies}
                      paint={surface.paint} editingMemoId={editingMemo?.id}
                      selected={showSelection ? selected : undefined} resizeMode={resizeMode} mobile={mobile}
                      movable={!viewport.hand} dragCancelled={viewport.dragCancelled}
                      onEditMemo={!viewport.hand && !cropping ? editMemo : undefined} />
                  </GeometryRevision>
                </HandleScale>
            </CanvasLayers>
          </Stage>
        </div>
      )}
      {!exportOpen && currentPlacement && currentAsset && !viewport.hand && <CanvasKeys
        placement={currentPlacement} asset={currentAsset} memo={currentMemo} mode={resizeMode} view={view}
        onEditMemo={!cropping && !editingMemo ? editMemo : undefined} />}
      {editingMemo && memoRect && (
        <div className="canvas-memo-editor" style={{
          left: view.x + memoRect.x * view.scale,
          top: view.y + memoRect.y * view.scale,
          width: memoRect.width,
          height: memoRect.height,
          scale: view.scale,
        }}>
          <MemoField ref={memoInput} key={editingMemo.id} memoId={editingMemo.id} fontSize={editingMemo.fontSize} backgroundColor={editingMemo.backgroundColor}
            savedUpdates={document.memoUpdates}
            onClose={() => {
              setMemoEditing(undefined)
              canvasArea.current?.focus({ preventScroll: true })
            }} />
        </div>
      )}
      {children}
    </div>
  )
}
