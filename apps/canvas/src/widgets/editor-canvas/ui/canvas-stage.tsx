import { Hand, Maximize, Minus, MousePointer2, Plus } from "lucide-react"
import type { Selection } from "../model/selection"
import { Button } from "react-aria-components/Button"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Group, Layer, Stage } from "react-konva"

import { attachedMemoRect, memoTextRect, readMemoBodies, type PlacementGeometry, type ProjectDocument, type Size } from "@/entities/project"

import { IconButton } from "@/shared/ui"

import { useViewport } from "../model/use-viewport"
import { MemoField } from "@/features/edit-project"
import { CanvasAsset } from "./canvas-asset"

type Props = {
  document: ProjectDocument
  zoomHost: HTMLDivElement | null
  toolsHost: HTMLDivElement | null
  topOverlay: RefObject<HTMLDivElement | null>
  bottomOverlay?: RefObject<HTMLElement | null>
  selected?: Selection
  cropping: boolean
  onSelect: (target: Selection | undefined) => void
  onEdit: (id: string, change: PlacementGeometry) => Promise<number | false>
  onResizeMemo: (id: string, size: Size) => Promise<number | false>
}

export function CanvasStage({ document, zoomHost, toolsHost, topOverlay, bottomOverlay, selected, cropping, onSelect, onEdit, onResizeMemo }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [editingMemoId, setEditingMemoId] = useState<string>()
  const [size, setSize] = useState<Size>()
  const [pointerFocused, setPointerFocused] = useState(false)
  const viewport = useViewport(selected, onSelect, size !== undefined)
  const assets = new Map(document.assets.map((asset) => [asset.id, asset]))
  const memos = new Map(document.memos.filter(({ hidden }) => !hidden).map((memo) => [memo.placementId, memo]))
  const currentPlacement = document.placements.find(({ id }) => id === selected)
  const currentMemo = selected ? memos.get(selected) : undefined
  const editingMemo = currentMemo?.id === editingMemoId ? currentMemo : undefined
  const memoRect = currentPlacement && editingMemo ? memoTextRect(attachedMemoRect(currentPlacement, editingMemo)) : undefined
  const { view } = viewport
  const bodies = useMemo(() => readMemoBodies(document.memoUpdates), [document.memoUpdates])

  function fitVisibleCanvas(onlyIfCovered = false) {
    if (!container.current || !topOverlay.current) return
    const canvasTop = container.current.getBoundingClientRect().top
    const panelTop = bottomOverlay?.current?.getBoundingClientRect().top
    const visibleBottom = panelTop === undefined ? undefined : panelTop - canvasTop
    if (onlyIfCovered) {
      if (!currentPlacement || visibleBottom === undefined) return
      const imageTop = view.y + currentPlacement.y * view.scale
      if (imageTop < visibleBottom) return
    }
    const titleBottom = topOverlay.current.getBoundingClientRect().bottom
    const headerBottom = topOverlay.current.parentElement?.getBoundingClientRect().bottom ?? titleBottom
    const topInset = Math.max(headerBottom, titleBottom) - canvasTop
    viewport.fit(Math.max(0, topInset), visibleBottom)
  }

  const keepImageVisible = useEffectEvent(() => {
    fitVisibleCanvas(true)
  })

  useEffect(() => {
    if (bottomOverlay) keepImageVisible()
  }, [bottomOverlay])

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
      {toolsHost && createPortal(
        <div className="editor-mode">
          <Button type="button" aria-label="선택" aria-pressed={!viewport.hand} onPress={() => viewport.setHand(false)}>
            <MousePointer2 aria-hidden="true" />
          </Button>
          <Button type="button" aria-label="화면 이동" aria-pressed={viewport.hand} onPress={() => viewport.setHand(true)}>
            <Hand aria-hidden="true" />
          </Button>
        </div>,
        toolsHost,
      )}
      {zoomHost && createPortal(
        <div className="editor-zoom" role="group" aria-label="캔버스 확대 및 축소">
          <IconButton type="button" aria-label="축소" onPress={() => viewport.zoom(false)}><Minus aria-hidden="true" /></IconButton>
          <output aria-label="확대율">{Math.round(viewport.view.scale * 100)}%</output>
          <IconButton type="button" aria-label="확대" onPress={() => viewport.zoom(true)}><Plus aria-hidden="true" /></IconButton>
          <TooltipTrigger>
            <IconButton type="button" aria-label="전체 보기" onPress={() => fitVisibleCanvas()}>
              <Maximize aria-hidden="true" />
            </IconButton>
            <Tooltip className="control-tooltip">전체 보기</Tooltip>
          </TooltipTrigger>
        </div>,
        zoomHost,
      )}
      {size && (
        <div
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
          <Stage ref={viewport.stage} {...size} onWheel={({ evt }) => viewport.wheel(evt)}>
            <Layer>
              <Group ref={viewport.scene} x={viewport.view.x} y={viewport.view.y} scaleX={viewport.view.scale} scaleY={viewport.view.scale}>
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
                        memoBody={memo && memo.id !== editingMemo?.id ? bodies.get(memo.id) ?? "" : ""}
                        editMemo={memo && !viewport.hand && !cropping ? () => setEditingMemoId(memo.id) : undefined}
                        selected={selected === placement.id}
                        cropping={cropping && selected === placement.id}
                        movable={!viewport.hand}
                        dragCancelled={viewport.dragCancelled}
                        onEdit={onEdit}
                        onResizeMemo={onResizeMemo}
                      />
                    )
                  })}
              </Group>
            </Layer>
          </Stage>
        </div>
      )}
      {editingMemo && memoRect && (
        <div className="canvas-memo-editor" style={{
          left: view.x + memoRect.x * view.scale,
          top: view.y + memoRect.y * view.scale,
          width: memoRect.width,
          height: memoRect.height,
          scale: view.scale,
        }}>
          <MemoField key={editingMemo.id} memoId={editingMemo.id} fontSize={editingMemo.fontSize}
            updates={document.memoUpdates.filter(({ memoId }) => memoId === editingMemo.id)}
            onClose={() => {
              setEditingMemoId(undefined)
              container.current?.querySelector<HTMLElement>(".editor-stage")?.focus({ preventScroll: true })
            }} />
        </div>
      )}
    </div>
  )
}
