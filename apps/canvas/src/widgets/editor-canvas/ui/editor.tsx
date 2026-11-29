import { Download, SlidersHorizontal } from "lucide-react"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import type { Ref } from "react"
import { useMemo, useRef, useState, useSyncExternalStore } from "react"

import type { ProjectDocument } from "@/entities/project"

import { ImageUpload, MemoSession, ProjectTitle, UnsavedMemos, useMemoSession, usePlacementEditing, useReadRevision } from "@/features/edit-project"
import { ImageExport, useExportSession } from "@/features/export-image"
import { CanvasStage } from "./canvas-stage"
import { EditorToolbar } from "./editor-toolbar"
import { Inspector } from "./inspector"
import { ObjectActionsContext, SelectedObjectContext } from "../model/object-editing"
import { useInspectorPanel } from "../model/use-inspector-panel"
import { ProjectDownload } from "@/features/project-archive"
import { IconButton } from "@/shared/ui"

import "./editor.css"

const mobileLayout = [
  "(max-width: 48rem)",
  "(pointer: coarse)",
  "(orientation: landscape) and (max-height: 32rem) and (pointer: fine) and (hover: none)",
].join(", ")

function subscribeToLayout(change: () => void) {
  const query = window.matchMedia(mobileLayout)
  query.addEventListener("change", change)
  return () => query.removeEventListener("change", change)
}

function isMobileLayout() {
  return window.matchMedia(mobileLayout).matches
}

type EditorProps = { document: ProjectDocument }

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

export function Editor({ document }: EditorProps) {
  const mobile = useSyncExternalStore(subscribeToLayout, isMobileLayout)
  const titleArea = useRef<HTMLDivElement>(null)
  const canvasArea = useRef<HTMLDivElement>(null)
  const inspectorPanel = useRef<HTMLElement>(null)
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [modeHost, setModeHost] = useState<HTMLDivElement | null>(null)
  const [scaleHost, setScaleHost] = useState<HTMLDivElement | null>(null)
  const inspector = useInspectorPanel(mobile, canvasArea)
  const {
    placement, selectedId, original, memo, resizeMode, selectPlacement,
    editPlacement, resizeMemo, selectResizeMode, placementFailed, memoResizeFailed,
  } = usePlacementEditing(document)
  const { unsaved, registerFlush, preserve, flushMemos, trackClose } = useMemoSession()
  const readSavedRevision = useReadRevision()
  const output = useExportSession(document.project.revision, readReadyRevision)
  const hasWriteNotice = placementFailed || memoResizeFailed || output.failed
  const openInspector = inspector.openOnDesktop
  const objectActions = useMemo(() => ({
    editPlacement, resizeMemo, openInspector,
  }), [editPlacement, resizeMemo, openInspector])

  async function readReadyRevision() {
    await flushMemos()
    return readSavedRevision()
  }

  return (
    <ObjectActionsContext value={objectActions}>
      <header className="editor-header">
        <EditorToolbar>
          <ImageUpload onAdded={selectPlacement} />
          <div className="editor-mode-slot" ref={setModeHost} />
          <div className="editor-export-slot">
            <ImageExportTrigger active={output.active} isDisabled={output.pending} triggerRef={output.trigger}
              onPress={() => { void output.toggle() }} />
          </div>
        </EditorToolbar>
        <div className="editor-document" ref={titleArea}>
          <ProjectTitle key={document.project.id} title={document.project.title} />
        </div>
        <div className="editor-file-actions" role="group" aria-label="파일 작업">
          <div className="editor-archive-slot">
            <ProjectDownload beforeDownload={async () => { await readReadyRevision() }} />
          </div>
        </div>
      </header>
      <div className="editor-workspace">
        <div className="editor-workbench">
          <MemoSession value={{ preserve, registerFlush, trackClose }}>
            <CanvasStage
              document={document}
              canvasArea={canvasArea}
              mobile={mobile}
              topOverlay={titleArea}
              inspectorPanel={inspectorPanel}
              zoomHost={zoomHost}
              scaleHost={scaleHost}
              modeHost={modeHost}
              selected={selectedId}
              resizeMode={resizeMode}
              onSelect={(next) => {
                selectPlacement(next)
                if (!next) inspector.closeForEmptySelection()
              }}
            >
              {hasWriteNotice && <div className="editor-write-notices">
                {placementFailed && <p role="alert">이미지 배치를 저장하지 못했습니다.</p>}
                {memoResizeFailed && <p role="alert">메모 크기를 저장하지 못했습니다.</p>}
                {output.failed && <p role="alert">편집 내용을 저장하지 못했습니다. 이미지 내보내기를 다시 시도해 주세요.</p>}
              </div>}
            </CanvasStage>
          </MemoSession>
          <div className="editor-dock">
            <div ref={setScaleHost} className="editor-scale-slot" />
            <div ref={setZoomHost} className="editor-zoom-slot" />
            {mobile && selectedId && !output.active && (
              <IconButton className="editor-properties-trigger" type="button" ref={inspector.trigger}
                aria-label="이미지 속성" aria-expanded={inspector.mobileOpen} aria-controls="editor-inspector"
                onPress={inspector.mobileOpen ? inspector.close : inspector.openOnMobile}>
                <SlidersHorizontal aria-hidden="true" />
              </IconButton>
            )}
          </div>
        </div>
        <ImageExport key={document.project.id}
          active={output.active}
          document={document}
          close={output.close}
          desktop={!mobile}
        />
        {!output.active && (
          <SelectedObjectContext value={{ placement, original, memo, resizeMode, selectResizeMode }}>
            <Inspector
              panelRef={inspectorPanel}
              mobile={mobile}
              open={inspector.open && Boolean(placement)}
              closeRef={inspector.closeButton}
              close={inspector.close}
            />
          </SelectedObjectContext>
        )}
      </div>
      <UnsavedMemos values={unsaved} />
    </ObjectActionsContext>
  )
}
