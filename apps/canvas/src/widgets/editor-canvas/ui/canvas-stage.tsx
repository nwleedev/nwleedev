import { Hand, Minus, MousePointer2, Plus } from "lucide-react"
import type { Selection } from "../model/selection"
import { Button } from "react-aria-components/Button"
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Group, Layer, Stage } from "react-konva"

import { attachedMemoRect, readMemoBodies, type PlacementGeometry, type ProjectDocument, type Size } from "@/entities/project"

import { Choice, IconButton } from "@/shared/ui"

import type { Region } from "@/features/export-image"
import { RegionPicker } from "./region-picker"
import { useViewport } from "../model/use-viewport"
import { MemoField } from "@/features/edit-project"
import { CanvasAsset } from "./canvas-asset"

type Props = {
  document: ProjectDocument
  zoomHost: HTMLDivElement | null
  toolsHost: HTMLDivElement | null
  bottomOverlay?: RefObject<HTMLElement | null>
  selection?: Region["kind"]
  onRegion: (region: Region) => void
  selected?: Selection
  cropping: boolean
  onSelect: (target: Selection | undefined) => void
  onEdit: (id: string, change: PlacementGeometry) => Promise<number | false>
  onResizeMemo: (id: string, size: Size) => Promise<number | false>
}

const inputOptions = { mouse: "마우스", trackpad: "터치패드" }

export function CanvasStage({ document, zoomHost, toolsHost, bottomOverlay, selection, onRegion, selected, cropping, onSelect, onEdit, onResizeMemo }: Props) {
  const viewport = useViewport(selected, onSelect)
  const container = useRef<HTMLDivElement>(null)
  const navigation = useRef<HTMLDivElement>(null)
  const [editingMemoId, setEditingMemoId] = useState<string>()
  const [size, setSize] = useState<Size>()
  const assets = new Map(document.assets.map((asset) => [asset.id, asset]))
  const memos = new Map(document.memos.filter(({ hidden }) => !hidden).map((memo) => [memo.placementId, memo]))
  const currentPlacement = document.placements.find(({ id }) => id === selected)
  const currentMemo = selected ? memos.get(selected) : undefined
  const editingMemo = currentMemo?.id === editingMemoId ? currentMemo : undefined
  const memoRect = currentPlacement && editingMemo ? attachedMemoRect(currentPlacement, editingMemo) : undefined
  const { view } = viewport
  const bodies = useMemo(() => readMemoBodies(document.memoUpdates), [document.memoUpdates])

  const keepImageVisible = useEffectEvent(() => {
    if (!currentPlacement || !container.current || !navigation.current) return
    const panel = bottomOverlay?.current
    if (!panel) return
    const canvasTop = container.current.getBoundingClientRect().top
    const visibleBottom = panel.getBoundingClientRect().top - canvasTop
    const imageTop = view.y + currentPlacement.y * view.scale
    if (imageTop < visibleBottom) return
    const topInset = navigation.current.getBoundingClientRect().bottom - canvasTop
    viewport.fit(Math.max(0, topInset), visibleBottom)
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
      <div ref={navigation} className="canvas-navigation" role="group" aria-label="캔버스 화면 조작">
        <Button className="control-button" type="button" onPress={() => {
          if (!container.current || !navigation.current) return
          const canvasTop = container.current.getBoundingClientRect().top
          const navigationBottom = navigation.current.getBoundingClientRect().bottom
          const overlayTop = bottomOverlay?.current?.getBoundingClientRect().top
          viewport.fit(Math.max(0, navigationBottom - canvasTop), overlayTop === undefined ? undefined : overlayTop - canvasTop)
        }}>전체 보기</Button>
        <Choice label="캔버스 입력 방식" hideLabel value={viewport.input}
          options={inputOptions} onChange={viewport.setInput} />
      </div>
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
        </div>,
        zoomHost,
      )}
      {size && (
        <div
          className="editor-stage"
          tabIndex={0}
          aria-label="캔버스 작업 영역"
          onPointerDownCapture={(event) => {
            setEditingMemoId(undefined)
            event.currentTarget.focus({ preventScroll: true })
            viewport.down(event)
          }}
          onPointerMoveCapture={viewport.move}
          onPointerUpCapture={viewport.end}
          onPointerCancelCapture={viewport.end}
          onLostPointerCapture={viewport.end}
          onBlur={() => viewport.setSpace(false)}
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
                        editMemo={memo && !viewport.hand && !cropping && !selection ? () => setEditingMemoId(memo.id) : undefined}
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
          width: memoRect.width * view.scale,
          height: memoRect.height * view.scale,
        }}>
          <MemoField key={editingMemo.id} memoId={editingMemo.id}
            updates={document.memoUpdates.filter(({ memoId }) => memoId === editingMemo.id)}
            onClose={() => {
              setEditingMemoId(undefined)
              container.current?.querySelector<HTMLElement>(".editor-stage")?.focus({ preventScroll: true })
            }} />
        </div>
      )}
      {selection && <RegionPicker key={selection} kind={selection} view={viewport.view} choose={onRegion} />}
    </div>
  )
}
