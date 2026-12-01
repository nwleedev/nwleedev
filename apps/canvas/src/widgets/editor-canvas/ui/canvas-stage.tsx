import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Group, Layer, Stage } from "react-konva"

import { attachedMemoRect, memoTextRect, readMemoBodies, type PlacementResizeMode, type ProjectDocument, type Size } from "@/entities/project"
import { MemoField, useMemoUpdates } from "@/features/edit-project"

import type { Selection } from "../model/selection"
import { readMemoViewport, useMemoViewportOffset } from "../model/use-memo-viewport"
import { useViewport } from "../model/use-viewport"
import { CanvasAsset } from "./canvas-asset"
import { CanvasKeys } from "./canvas-keys"
import { readCanvasPaint, type CanvasPaint } from "./canvas-paint"
import { CanvasFit, CanvasMode, CanvasZoom } from "./canvas-tools"

type CanvasSurface = { size: Size; paint: CanvasPaint }
type MemoEditing = { id: string; viewport: ReturnType<typeof readMemoViewport> }

type CanvasStageProps = {
  document: ProjectDocument
  canvasArea: RefObject<HTMLDivElement | null>
  mobile: boolean
  exportOpen: boolean
  zoomHost: HTMLDivElement | null
  modeHost: HTMLDivElement | null
  topOverlay: RefObject<HTMLElement | null>
  dock: RefObject<HTMLDivElement | null>
  inspectorPanel: RefObject<HTMLElement | null>
  selected?: Selection
  resizeMode: PlacementResizeMode
  onSelect: (target: Selection | undefined) => void
}

export function CanvasStage({ document, canvasArea, mobile, exportOpen, zoomHost, modeHost, topOverlay, dock, inspectorPanel, selected, resizeMode, onSelect, children }: PropsWithChildren<CanvasStageProps>) {
  const showSelection = !mobile || !exportOpen
  const cropping = resizeMode === "crop"
  const container = useRef<HTMLDivElement>(null)
  const memoInput = useRef<HTMLTextAreaElement>(null)
  const [memoEditing, setMemoEditing] = useState<MemoEditing>()
  const [surface, setSurface] = useState<CanvasSurface>()
  const [pointerFocused, setPointerFocused] = useState(false)
  const editMemo = useCallback((id: string) => {
    setMemoEditing({ id, viewport: mobile ? readMemoViewport() : undefined })
  }, [mobile])
  const tapMemo = mobile && !cropping && !exportOpen ? editMemo : undefined
  const viewport = useViewport(selected, onSelect, surface !== undefined, !exportOpen, tapMemo)
  const assets = useMemo(() => new Map(document.assets.map((asset) => [asset.id, asset])), [document.assets])
  const memos = useMemo(
    () => new Map(document.memos.filter(({ hidden }) => !hidden).map((memo) => [memo.placementId, memo])),
    [document.memos],
  )
  const currentPlacement = document.placements.find(({ id }) => id === selected)
  const currentAsset = currentPlacement && assets.get(currentPlacement.assetId)
  const currentMemo = selected ? memos.get(selected) : undefined
  const editingMemo = currentMemo?.id === memoEditing?.id ? currentMemo : undefined
  const memoRect = currentPlacement && editingMemo ? memoTextRect(attachedMemoRect(currentPlacement, editingMemo)) : undefined
  const { y, scale } = viewport.view
  const memoOrigin = memoRect ? y + (memoRect.y * scale) : undefined
  const memoOffset = useMemoViewportOffset(container, memoInput, memoEditing?.viewport, memoOrigin, scale)
  const view = { ...viewport.view, y: y + memoOffset }
  const updates = useMemoUpdates(document.memoUpdates)
  const bodies = useMemo(() => readMemoBodies(updates), [updates])

  function fitVisibleCanvas() {
    viewport.fit(() => {
      if (!container.current || !topOverlay.current) return undefined
      const canvas = container.current.getBoundingClientRect()
      let left = canvas.left
      let right = canvas.right
      let top = Math.max(canvas.top, topOverlay.current.getBoundingClientRect().bottom)
      let bottom = canvas.bottom
      const visible = window.visualViewport
      if (visible && visible.scale > 1) {
        left = Math.max(left, visible.offsetLeft)
        right = Math.min(right, visible.offsetLeft + visible.width)
        top = Math.max(top, visible.offsetTop)
        bottom = Math.min(bottom, visible.offsetTop + visible.height)
      }
      const inspector = inspectorPanel.current
      const panel = inspector?.dataset.open === "true" ? inspector.getBoundingClientRect() : undefined
      const dockBounds = mobile && panel ? undefined : dock.current?.getBoundingClientRect()
      if (dockBounds?.height && dockBounds.bottom > top) bottom = Math.min(bottom, dockBounds.top)
      if (right <= left || bottom <= top) return undefined
      return {
        area: { x: left - canvas.left, y: top - canvas.top, width: right - left, height: bottom - top },
        panel: panel && { x: panel.left - canvas.left, y: panel.top - canvas.top, width: panel.width, height: panel.height },
      }
    })
  }

  useEffect(() => {
    const canvas = container.current
    if (!canvas) return
    const paint = readCanvasPaint(canvas)
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      setSurface({ size: { width, height }, paint })
    })
    observer.observe(canvas)
    return () => observer.disconnect()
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
          }}
          onKeyUp={(event) => {
            if (event.code === "Space") viewport.setSpace(false)
          }}
        >
          <Stage ref={viewport.stage} width={surface.size.width} height={surface.size.height} onWheel={({ evt }) => viewport.wheel(evt)}>
            <Layer>
              <Group ref={viewport.scene} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
                  {document.placements.map((placement) => {
                    const asset = assets.get(placement.assetId)
                    const memo = memos.get(placement.id)
                    if (!asset) return null
                    return (
                      <CanvasAsset
                        key={`${placement.id}:${asset.id}`}
                        asset={asset}
                        paint={surface.paint}
                        placement={placement}
                        revision={document.project.revision}
                        memo={memo}
                        memoBody={memo && memo.id !== editingMemo?.id ? bodies.get(memo.id) ?? "" : undefined}
                        onEditMemo={!viewport.hand && !cropping ? editMemo : undefined}
                        selected={showSelection && selected === placement.id}
                        selectionScale={showSelection && selected === placement.id ? view.scale : undefined}
                        mobile={mobile}
                        resizeMode={showSelection && selected === placement.id ? resizeMode : undefined}
                        movable={!viewport.hand}
                        dragCancelled={viewport.dragCancelled}
                      />
                    )
                  })}
              </Group>
            </Layer>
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
            updates={updates.filter(({ memoId }) => memoId === editingMemo.id)}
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
