import { ToggleButton } from "react-aria-components/ToggleButton"
import { Download, SlidersHorizontal } from "lucide-react"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import type { Ref } from "react"
import { useRef, useState, useSyncExternalStore } from "react"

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

type ImageExportTriggerProps = {
  active: boolean
  isDisabled: boolean
  triggerRef: Ref<HTMLButtonElement>
  onPress: () => void
}

function ImageExportTrigger({ active, isDisabled, triggerRef, onPress }: ImageExportTriggerProps) {
  return (
    <TooltipTrigger>
      <IconButton
        ref={triggerRef}
        className="image-export-trigger"
        type="button"
        aria-label="이미지 내보내기"
        aria-expanded={active}
        isDisabled={isDisabled}
        onPress={onPress}
      >
        <Download aria-hidden="true" />
      </IconButton>
      <Tooltip className="control-tooltip">이미지 내보내기</Tooltip>
    </TooltipTrigger>
  )
}

export function Editor({ document }: Props) {
  const mobile = useSyncExternalStore(subscribeToLayout, isMobileLayout)
  const titleArea = useRef<HTMLDivElement>(null)
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [modeHost, setModeHost] = useState<HTMLDivElement | null>(null)
  const [scaleHost, setScaleHost] = useState<HTMLDivElement | null>(null)
  const inspector = useInspectorPanel(mobile)
  const {
    placement, selectedId, original, memo, cropActive, selectPlacement,
    editPlacement, resizeMemo, toggleCrop, placementFailed, memoResizeFailed,
  } = usePlacementEditing(document)
  const { unsaved, registerFlush, preserve, flushMemos, trackClose } = useMemoSession()
  const readSavedRevision = useReadRevision()
  const output = useExportSession(document.project.revision, readReadyRevision)

  async function readReadyRevision() {
    await flushMemos()
    return readSavedRevision()
  }

  return (
    <>
      <EditorHeader title={document.project.title} titleAreaRef={titleArea}
        toolbar={
          <>
            <ImageUpload onAdded={(placementId) => {
              selectPlacement(placementId)
              inspector.revealOnDesktop()
            }} />
            <div className="editor-mode-slot" ref={setModeHost} />
            <div className="editor-export-slot">
              <ImageExportTrigger active={output.active} isDisabled={output.pending} triggerRef={output.trigger}
                onPress={() => { void output.toggle() }} />
            </div>
          </>
        }>
        <div className="editor-archive-slot">
          <ProjectDownload title={document.project.title} beforeDownload={async () => { await readReadyRevision() }} />
        </div>
      </EditorHeader>
      {output.failed && <p role="alert">편집 내용을 저장하지 못했습니다. 이미지 내보내기를 다시 시도해 주세요.</p>}
      <div className="editor-workspace" ref={inspector.workspace}>
        <div className="editor-workbench">
          <MemoSession value={{ preserve, registerFlush, trackClose }}>
            <CanvasStage
              document={document}
              topOverlay={titleArea}
              bottomOverlay={inspector.mobileOpen && !output.active ? inspector.panel : undefined}
              zoomHost={zoomHost}
              scaleHost={scaleHost}
              modeHost={modeHost}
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
          <div className="editor-dock">
            <div ref={setScaleHost} className="editor-scale-slot" />
            <div ref={setZoomHost} className="editor-zoom-slot" />
            {mobile && selectedId && !output.active && !inspector.mobileOpen && (
              <IconButton className="editor-properties-trigger" type="button" ref={inspector.trigger}
                aria-label="이미지 속성" aria-expanded={false} aria-controls="editor-inspector" onPress={inspector.openOnMobile}>
                <SlidersHorizontal aria-hidden="true" />
              </IconButton>
            )}
          </div>
        </div>
        {output.active ? <ImageExport
          document={document}
          close={output.close}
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
