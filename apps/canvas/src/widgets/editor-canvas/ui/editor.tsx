import { ToggleButton } from "react-aria-components/ToggleButton"
import { Download } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import { useState, useSyncExternalStore } from "react"

import type { ProjectDocument } from "@/entities/project"

import { ImageUpload, MemoSession, UnsavedMemos, useMemoSession, usePlacementEditing, useReadRevision } from "@/features/edit-project"
import { ImageExport, useExportSession } from "@/features/export-image"
import { CanvasStage } from "./canvas-stage"
import { EditorHeader } from "./editor-header"
import { Inspector } from "./inspector"
import { useInspectorPanel } from "../model/use-inspector-panel"
import { ProjectDownload } from "@/features/project-archive"
import { IconButton } from "@/shared/ui"

import "./editor.css"

const mobileLayout = "(max-width: 48rem)"

function subscribeToLayout(change: () => void) {
  const query = window.matchMedia(mobileLayout)
  query.addEventListener("change", change)
  return () => query.removeEventListener("change", change)
}

function isMobileLayout() {
  return window.matchMedia(mobileLayout).matches
}

type Props = { document: ProjectDocument }

export function Editor({ document }: Props) {
  const mobile = useSyncExternalStore(subscribeToLayout, isMobileLayout)
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [toolsHost, setToolsHost] = useState<HTMLDivElement | null>(null)
  const inspector = useInspectorPanel(mobile)
  const {
    placement, selectedId, original, memo, cropActive, selectPlacement,
    editPlacement, resizeMemo, toggleCrop, placementFailed, memoResizeFailed,
  } = usePlacementEditing(document)
  const { unsaved, registerFlush, preserve, flushMemos, trackClose } = useMemoSession()
  const readSavedRevision = useReadRevision()
  const [drawing, setDrawing] = useState(false)
  const output = useExportSession(document.project.revision, readReadyRevision)

  async function readReadyRevision() {
    await flushMemos()
    return readSavedRevision()
  }

  const exportTrigger = (
    <TooltipTrigger>
      <IconButton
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
      </IconButton>
      <Tooltip className="editor-tooltip">이미지 내보내기</Tooltip>
    </TooltipTrigger>
  )

  return (
    <>
      <EditorHeader title={document.project.title}>
        <div className="editor-tools" role="group" aria-label="편집 도구">
          {mobile && exportTrigger}
          <div ref={setToolsHost} className="editor-mode-slot" />
          <div className="editor-upload-slot">
            <ImageUpload onAdded={(placementId) => {
              selectPlacement(placementId)
              inspector.revealOnDesktop()
            }} />
          </div>
          {!mobile && exportTrigger}
        </div>
        <div className="editor-file-actions">
          <div className="editor-archive-slot">
            <ProjectDownload title={document.project.title} beforeDownload={async () => { await readReadyRevision() }} />
          </div>
          <div ref={setZoomHost} className="editor-zoom-slot" />
        </div>
      </EditorHeader>
      {output.failed && <p role="alert">편집 내용을 저장하지 못했습니다. 이미지 내보내기를 다시 시도해 주세요.</p>}
      <div className="editor-workspace" ref={inspector.workspace}>
        <MemoSession value={{ preserve, registerFlush, trackClose }}>
          <CanvasStage
            document={document}
            bottomOverlay={inspector.mobileOpen && !output.active ? inspector.panel : undefined}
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
              if (next) inspector.revealOnDesktop()
            }}
            onEdit={editPlacement}
            onResizeMemo={resizeMemo}
          />
        </MemoSession>
        {(!output.active && !inspector.mobileOpen) && <div className="editor-touch-tools">
          <Button
            type="button"
            ref={inspector.trigger}
            aria-expanded={false}
            aria-controls="editor-inspector"
            isDisabled={!selectedId}
            onPress={inspector.openOnMobile}
          >
            이미지 속성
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
          open={inspector.open && (mobile || Boolean(placement))}
          closeRef={inspector.closeButton}
          panelRef={inspector.panel}
          close={inspector.close}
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
            onChange={toggleCrop}>
            자르기
          </ToggleButton>}
        </Inspector>}
      </div>
      <UnsavedMemos values={unsaved} />
    </>
  )
}
