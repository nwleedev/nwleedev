import { ToggleButton } from "react-aria-components/ToggleButton"
import { Download } from "lucide-react"
import type { Selection } from "../model/selection"
import { Label } from "react-aria-components/Label"
import { TextArea } from "react-aria-components/TextArea"
import { TextField } from "react-aria-components/TextField"
import { Button } from "react-aria-components/Button"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"

import type { PlacementGeometry, ProjectDocument } from "@/entities/project"

import { useEditMemo, useEditPlacement, useReadRevision } from "@/features/edit-project"
import { ImageExport } from "@/features/export-image"
import { CanvasStage } from "./canvas-stage"
import { EditorHeader } from "./editor-header"
import { ImageUpload } from "./image-upload"
import { Inspector } from "./inspector"
import { useExportSession } from "../model/use-export-session"
import { useMemoSession } from "../model/use-memo-session"
import { MemoField } from "./memo-field"
import { ProjectDownload } from "@/features/project-archive"

import "./editor-page.css"

const mobileLayout = "(max-width: 48rem)"

function subscribeToLayout(change: () => void) {
  const query = window.matchMedia(mobileLayout)
  query.addEventListener("change", change)
  return () => query.removeEventListener("change", change)
}

function isMobileLayout() {
  return window.matchMedia(mobileLayout).matches
}

export function EditorPage({ document }: { document: ProjectDocument }) {
  const mobile = useSyncExternalStore(subscribeToLayout, isMobileLayout)
  const { updatePlacement } = useEditPlacement()
  const { updateMemoSize } = useEditMemo()
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [toolsHost, setToolsHost] = useState<HTMLDivElement | null>(null)
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false)
  const [desktopInspectorOpen, setDesktopInspectorOpen] = useState(true)
  const inspectorOpen = mobile ? mobileInspectorOpen : desktopInspectorOpen
  const setInspectorOpen = mobile ? setMobileInspectorOpen : setDesktopInspectorOpen
  const stageHost = useRef<HTMLDivElement>(null)
  const inspectorTrigger = useRef<HTMLButtonElement>(null)
  const inspectorClose = useRef<HTMLButtonElement>(null)
  const [selected, select] = useState<Selection>()
  const [cropTarget, setCropTarget] = useState<Selection>()
  const [placementFailed, setPlacementFailed] = useState(false)
  const [memoResizeFailed, setMemoResizeFailed] = useState(false)
  const placement = document.placements.find(({ id }) => id === selected)
  const selectedId = placement?.id
  const cropActive = !!placement && placement.keepRatio === false && cropTarget === selectedId
  const memo = document.memos.find(({ placementId }) => placementId === selectedId)
  const original = document.assets.find(({ id }) => id === placement?.assetId)
  const { unsaved, registerFlush, preserve, flushMemos } = useMemoSession()
  const readSavedRevision = useReadRevision()
  const [drawing, setDrawing] = useState(false)
  const output = useExportSession(document.project.revision, flushMemos)

  useLayoutEffect(() => {
    if (mobileInspectorOpen) inspectorClose.current?.focus()
  }, [mobileInspectorOpen])

  function selectPlacement(next: Selection | undefined) {
    if (next !== selected) setCropTarget(undefined)
    select(next)
  }

  async function editPlacement(id: string, change: PlacementGeometry) {
    try {
      await updatePlacement(id, change)
      if (change.kind === "ratio" && change.keepRatio) setCropTarget(undefined)
      setPlacementFailed(false)
      return true
    } catch {
      setPlacementFailed(true)
      return false
    }
  }

  const exportTrigger = (
    <TooltipTrigger>
      <Button
        ref={output.trigger}
        className="image-export-trigger"
        type="button"
        aria-label="이미지 내보내기"
        aria-expanded={output.active}
        isDisabled={output.pending}
        onPress={() => {
          setDrawing(false)
          void output.toggle()
        }}
      >
        <Download aria-hidden="true" />
      </Button>
      <Tooltip className="editor-tooltip">이미지 내보내기</Tooltip>
    </TooltipTrigger>
  )

  return (
    <main className="editor-page">
      <EditorHeader title={document.project.title}>
        <div className="editor-tools" role="group" aria-label="편집 도구">
          {mobile && exportTrigger}
          <div ref={setToolsHost} className="editor-mode-slot" />
          <div className="editor-upload-slot">
            <ImageUpload onAdded={(placementId) => {
              selectPlacement(placementId)
              if (!mobile) setDesktopInspectorOpen(true)
            }} />
          </div>
          {!mobile && exportTrigger}
        </div>
        <div className="editor-file-actions">
          <div className="editor-archive-slot">
            <ProjectDownload title={document.project.title} beforeDownload={async () => {
              await flushMemos()
              await readSavedRevision()
            }} />
          </div>
          <div ref={setZoomHost} className="editor-zoom-slot" />
        </div>
      </EditorHeader>
      {output.failed && <p role="alert">편집 내용을 저장하지 못했습니다. 이미지 내보내기를 다시 시도해 주세요.</p>}
      <div className="editor-workspace" ref={stageHost}>
        <CanvasStage
          document={document}
          zoomHost={zoomHost}
          toolsHost={toolsHost}
          selection={output.active && drawing && output.scope !== "all" ? output.scope : undefined}
          onRegion={(region) => {
            output.setRegion(region)
            setDrawing(false)
          }}
          selected={selectedId}
          cropping={cropActive}
          onSelect={(next) => {
            selectPlacement(next)
            if (!mobile && next) setDesktopInspectorOpen(true)
          }}
          onEdit={editPlacement}
          onResizeMemo={async (id, size) => {
            try {
              await updateMemoSize(id, size)
              setMemoResizeFailed(false)
            } catch {
              setMemoResizeFailed(true)
            }
          }}
        />
        {!output.active && <div className="editor-touch-tools" data-open={inspectorOpen}>
          <Button
            type="button"
            ref={inspectorTrigger}
            aria-expanded={inspectorOpen}
            aria-controls="editor-inspector"
            isDisabled={!selectedId && !inspectorOpen}
            onPress={() => setInspectorOpen(!inspectorOpen)}
          >
            {inspectorOpen ? "캔버스 편집" : "이미지 속성"}
          </Button>
        </div>}
        {output.active ? <ImageExport
          document={document}
          scope={output.scope}
          region={output.region}
          selectScope={output.selectScope}
          drawing={drawing}
          startDrawing={() => setDrawing(true)}
          close={drawing ? () => setDrawing(false) : output.close}
        /> : <Inspector
          open={inspectorOpen}
          closeRef={inspectorClose}
          close={() => {
            setInspectorOpen(false)
            if (mobile) inspectorTrigger.current?.focus()
            else stageHost.current?.querySelector<HTMLElement>(".editor-stage")?.focus()
          }}
          original={original}
          placement={placement}
          memo={memo}
          placementFailed={placementFailed}
          memoResizeFailed={memoResizeFailed}
          editPlacement={editPlacement}
          cropping={cropActive}
        >
          {placement && <ToggleButton className="control-button editor-crop-toggle"
            isDisabled={placement.keepRatio !== false}
            isSelected={cropActive}
            onChange={(enabled) => setCropTarget(enabled ? placement.id : undefined)}>
            자르기
          </ToggleButton>}
          {document.memos.map(({ id, placementId }) => (
            <div key={id} hidden={placementId !== selectedId}>
              <MemoField
                memoId={id}
                updates={document.memoUpdates.filter((update) => update.memoId === id)}
                preserve={preserve}
                registerFlush={registerFlush}
              />
            </div>
          ))}
        </Inspector>}
      </div>
      {Array.from(unsaved, ([id, value]) => (
        <TextField key={id} isReadOnly value={value}>
          <Label>저장하지 못한 메모</Label>
          <TextArea />
        </TextField>
      ))}
    </main>
  )
}
