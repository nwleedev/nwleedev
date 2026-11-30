import { useEffect, useMemo, useRef, useState, type PropsWithChildren, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Group, Layer, Stage } from "react-konva"

import { attachedMemoRect, memoTextRect, readMemoBodies, type PlacementResizeMode, type ProjectDocument, type Size } from "@/entities/project"
import { MemoField } from "@/features/edit-project"

import type { Selection } from "../model/selection"
import { useMemoViewportOffset } from "../model/use-memo-viewport"
import { useViewport } from "../model/use-viewport"
import { CanvasAsset, CanvasCropGuide } from "./canvas-asset"
import { CanvasKeys } from "./canvas-keys"
import { CanvasFit, CanvasMode, CanvasZoom } from "./canvas-tools"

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
  const [editingMemoId, setEditingMemoId] = useState<string>()
  const [size, setSize] = useState<Size>()
  const [pointerFocused, setPointerFocused] = useState(false)
  const tapMemo = mobile && !cropping && !exportOpen ? setEditingMemoId : undefined
  const viewport = useViewport(selected, onSelect, size !== undefined, !exportOpen, tapMemo)
  const assets = new Map(document.assets.map((asset) => [asset.id, asset]))
  const memos = new Map(document.memos.filter(({ hidden }) => !hidden).map((memo) => [memo.placementId, memo]))
  const currentPlacement = document.placements.find(({ id }) => id === selected)
  const currentAsset = currentPlacement && assets.get(currentPlacement.assetId)
  const currentMemo = selected ? memos.get(selected) : undefined
  const editingMemo = currentMemo?.id === editingMemoId ? currentMemo : undefined
  const memoRect = currentPlacement && editingMemo ? memoTextRect(attachedMemoRect(currentPlacement, editingMemo)) : undefined
  const editingOffset = useMemoViewportOffset(container, mobile ? memoRect : undefined, viewport.view)
  const view = { ...viewport.view, y: viewport.view.y + editingOffset }
  const bodies = useMemo(() => readMemoBodies(document.memoUpdates), [document.memoUpdates])

  function fitVisibleCanvas() {
    if (!container.current || !topOverlay.current) return
    const canvas = container.current.getBoundingClientRect()
    const topInset = topOverlay.current.getBoundingClientRect().bottom - canvas.top
    const dockBounds = dock.current?.getBoundingClientRect()
    const bottomInset = dockBounds?.height ? Math.max(0, canvas.bottom - dockBounds.top) : 0
    const panel = inspectorPanel.current?.getBoundingClientRect()
    const obstruction = panel && {
      x: panel.left - canvas.left,
      y: panel.top - canvas.top,
      width: panel.width,
      height: panel.height,
    }
    viewport.fit(Math.max(0, topInset), bottomInset, obstruction)
  }

  useEffect(() => {
    if (!container.current) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      setSize({ width, height })
    })
    observer.observe(container.current)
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
      {size && (
        <div
          ref={canvasArea}
          className="editor-stage"
          tabIndex={0}
          aria-label="캔버스 작업 영역"
          data-pointer-focused={pointerFocused || undefined}
          onPointerDownCapture={(event) => {
            setPointerFocused(true)
            setEditingMemoId(undefined)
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
            if (event.code === "Space") {
              event.preventDefault()
              viewport.setSpace(true)
            }
          }}
          onKeyUp={(event) => {
            if (event.code === "Space") viewport.setSpace(false)
          }}
        >
          <Stage ref={viewport.stage} width={size.width} height={size.height} onWheel={({ evt }) => viewport.wheel(evt)}>
            <Layer>
              {showSelection && cropping && currentPlacement && currentAsset && (
                <Group x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
                  <CanvasCropGuide asset={currentAsset} placement={currentPlacement} />
                </Group>
              )}
              <Group ref={viewport.scene} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
                  {document.placements.map((placement) => {
                    const asset = assets.get(placement.assetId)
                    const memo = memos.get(placement.id)
                    if (!asset) return null
                    return (
                      <CanvasAsset
                        key={`${placement.id}:${asset.id}`}
                        asset={asset}
                        placement={placement}
                        revision={document.project.revision}
                        memo={memo}
                        memoBody={memo && memo.id !== editingMemo?.id ? bodies.get(memo.id) ?? "" : undefined}
                        onEditMemo={!viewport.hand && !cropping ? setEditingMemoId : undefined}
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
        onEditMemo={!cropping && !editingMemo ? setEditingMemoId : undefined} />}
      {editingMemo && memoRect && (
        <div className="canvas-memo-editor" style={{
          left: view.x + memoRect.x * view.scale,
          top: view.y + memoRect.y * view.scale,
          width: memoRect.width,
          height: memoRect.height,
          scale: view.scale,
        }}>
          <MemoField key={editingMemo.id} memoId={editingMemo.id} fontSize={editingMemo.fontSize} backgroundColor={editingMemo.backgroundColor}
            updates={document.memoUpdates.filter(({ memoId }) => memoId === editingMemo.id)}
            onClose={() => {
              setEditingMemoId(undefined)
              canvasArea.current?.focus({ preventScroll: true })
            }} />
        </div>
      )}
      {children}
    </div>
  )
}
