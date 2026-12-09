import { Image, ImageDown, SlidersHorizontal } from "lucide-react"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import { Activity, useCallback, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react"

import type { ProjectDocument } from "@/entities/project"

import {
  GeometryRevision, ImageUpload, MemoSession, ProjectTitle, UnsavedMemos, UploadButton, UploadTool, useMemoSession,
  usePlacementEditing, useReadRevision,
} from "@/features/edit-project"
import { ImageExport, useExportSession } from "@/features/export-image"
import { CanvasStage } from "./canvas-stage"
import { CompactTools } from "./compact-tools"
import { EditorToolbar } from "./editor-toolbar"
import { Inspector } from "./inspector"
import { ObjectActionsContext, SelectedObjectContext } from "../model/object-editing"
import { useInspectorPanel } from "../model/use-inspector-panel"
import { ProjectDownload } from "@/features/project-archive"
import { IconButton, observeSheetViewport, ToastProvider, useMediaQuery, useMobileLayout } from "@/shared/ui"

import "./editor.css"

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
        <ImageDown aria-hidden="true" />
        <span className="editor-file-label">내보내기</span>
      </IconButton>
      <Tooltip className="control-tooltip">이미지 내보내기</Tooltip>
    </TooltipTrigger>
  )
}

export function Editor({ document }: EditorProps) {
  const mobile = useMobileLayout()
  const empty = document.placements.length === 0
  const narrow = useMediaQuery("(max-width: 1050px)")
  const short = useMediaQuery("(max-height: 22rem)")
  const compact = !mobile && narrow
  const header = useRef<HTMLElement>(null)
  const fileActions = useRef<HTMLDivElement>(null)
  const canvasArea = useRef<HTMLDivElement>(null)
  const inspectorPanel = useRef<HTMLElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  const [headerNotices, setHeaderNotices] = useState<HTMLDivElement | null>(null)
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [modeHost, setModeHost] = useState<HTMLDivElement | null>(null)
  const [mobileInspectorPresent, setMobileInspectorPresent] = useState(false)
  const handledDeletionFocus = useRef<string | undefined>(undefined)
  const inspector = useInspectorPanel(mobile, canvasArea)
  const { open: hasOpenInspector, closeForEmptySelection, restoreFocus } = inspector
  const {
    placement, selectedId, original, memo, resizeMode, selectPlacement,
    editPlacement, resizeMemo, selectResizeMode, deleteSelectedPlacement, placementDeletionCompleted,
    placementDeletionPending, placementDeletionFailed, placementFailed, memoResizeFailed,
  } = usePlacementEditing(document)
  const { unsaved, session, flushMemos } = useMemoSession(document.memoUpdates)
  const readSavedRevision = useReadRevision()
  const output = useExportSession(document.project.revision, readReadyRevision)
  const mobileExportOpen = mobile && output.active
  const inspectorOpen = inspector.open && Boolean(placement)
  const inspectorVisible = inspectorOpen && !output.active
  const mobileInspectorOpen = mobile && (inspectorVisible || mobileInspectorPresent)
  const uploadNoticeHost = mobile && (mobileInspectorOpen || short) ? headerNotices : null
  const focusAfterDeletion = useCallback(() => {
    if (!placementDeletionCompleted || placementDeletionCompleted === handledDeletionFocus.current) return
    handledDeletionFocus.current = placementDeletionCompleted
    if (selectedId && selectedId !== placementDeletionCompleted) return
    canvasArea.current?.focus({ preventScroll: true })
  }, [placementDeletionCompleted, selectedId])
  const finishInspectorExit = useCallback(() => {
    if (placementDeletionCompleted && placementDeletionCompleted !== handledDeletionFocus.current) {
      focusAfterDeletion()
      return
    }
    restoreFocus()
  }, [focusAfterDeletion, placementDeletionCompleted, restoreFocus])

  useLayoutEffect(() => {
    if (inspectorVisible && !mobile) return observeSheetViewport(inspectorPanel.current)?.unsubscribe
  }, [inspectorVisible, mobile])
  useLayoutEffect(() => {
    if (!placementDeletionCompleted || placementDeletionCompleted === handledDeletionFocus.current) return
    if (selectedId && selectedId !== placementDeletionCompleted) {
      focusAfterDeletion()
      return
    }
    if (hasOpenInspector) {
      closeForEmptySelection()
      return
    }
    if (!mobile || !inspectorPanel.current) focusAfterDeletion()
  }, [placementDeletionCompleted, hasOpenInspector, closeForEmptySelection, selectedId, focusAfterDeletion, mobile])
  const hasWriteNotice = (placementFailed || memoResizeFailed) || (placementDeletionFailed || output.failed)
  const openInspector = inspector.openOnDesktop
  const objectActions = useMemo(() => ({
    deleteSelectedPlacement, editPlacement, resizeMemo, openInspector,
  }), [deleteSelectedPlacement, editPlacement, resizeMemo, openInspector])
  const selectedObject = useMemo(() => ({
    placement, original, memo, resizeMode, selectResizeMode, placementDeletionPending,
  }), [placement, original, memo, resizeMode, selectResizeMode, placementDeletionPending])

  async function readReadyRevision() {
    await flushMemos()
    return readSavedRevision()
  }

  return (
    <ToastProvider
      anchor={mobile ? dock : fileActions}
      mobile={mobile}
      overlayOpen={mobileInspectorOpen || output.active}
      placement="canvas"
    >
      <ObjectActionsContext value={objectActions}>
      <header className="editor-header" ref={header} data-export-open={mobileExportOpen}
        data-inspector-open={mobileInspectorOpen}>
        <EditorToolbar>
          <div className="editor-document">
            <ProjectTitle key={document.project.id} title={document.project.title} noticeHost={headerNotices} />
          </div>
        </EditorToolbar>
        <div className="editor-file-actions" ref={fileActions} role="group" aria-label="파일 작업">
          <ImageExportTrigger active={output.active} isDisabled={output.pending || empty}
            triggerRef={output.trigger} onPress={output.toggle} />
          <div className="editor-archive-slot">
            <ProjectDownload beforeDownload={readReadyRevision}
              menuAnchor={mobile ? fileActions : undefined} noticeHost={headerNotices} />
          </div>
        </div>
        <div className="editor-header-notices" ref={setHeaderNotices} />
      </header>
      <div className="editor-workspace">
        <ImageUpload onAdded={selectPlacement}>
          <div className="editor-workbench">
            <MemoSession value={session}>
              <CanvasStage
                document={document}
                canvasArea={canvasArea}
                mobile={mobile}
                exportOpen={output.active}
                viewportGesturesEnabled={!mobileInspectorOpen}
                topOverlay={header}
                dock={dock}
                inspectorPanel={inspectorPanel}
                zoomHost={zoomHost}
                modeHost={modeHost}
                selected={selectedId}
                resizeMode={resizeMode}
                onDeletePlacement={deleteSelectedPlacement}
                onSelect={(next) => {
                  selectPlacement(next)
                  if (!next) inspector.closeForEmptySelection()
                  else if (next !== selectedId) openInspector()
                }}
              >
                {empty && <div className="editor-empty-canvas">
                  <div className="editor-empty-content">
                    <Image aria-hidden="true" />
                    <p>캔버스에 이미지가 없습니다.</p>
                    <UploadButton />
                  </div>
                </div>}
                {hasWriteNotice && <div className="editor-write-notices">
                  {placementFailed && <p role="alert">이미지 배치를 저장하지 못했습니다.</p>}
                  {placementDeletionFailed && <p role="alert">객체를 삭제하지 못했습니다.</p>}
                  {memoResizeFailed && <p role="alert">메모 크기를 저장하지 못했습니다.</p>}
                  {output.failed && <p role="alert">편집 내용을 저장하지 못했습니다. 이미지 내보내기를 다시 시도해 주세요.</p>}
                </div>}
              </CanvasStage>
            </MemoSession>
            <div className="editor-dock" ref={dock} data-compact={compact} data-export-open={mobileExportOpen}>
              {!mobile && <div ref={setZoomHost} className="editor-zoom-slot" />}
              <div className="editor-tools">
                <UploadTool noticeHost={uploadNoticeHost} />
                <CompactTools key={String(compact)} compact={compact} trigger={inspector.compactTrigger}>
                  <div className="editor-mode-slot" ref={setModeHost} />
                  {selectedId && !output.active && (
                    <IconButton className="editor-properties-trigger" type="button" ref={inspector.trigger}
                      aria-label="이미지 속성" aria-expanded={inspector.open} aria-controls="editor-inspector"
                      onPress={inspector.open ? inspector.close : inspector.openPanel}>
                      <SlidersHorizontal aria-hidden="true" />
                      <span className="editor-tool-label">이미지 속성</span>
                    </IconButton>
                  )}
                </CompactTools>
                {mobile && !mobileInspectorOpen && <div ref={setZoomHost} />}
              </div>
            </div>
          </div>
        </ImageUpload>
        <ImageExport key={document.project.id}
          active={output.active}
          document={document}
          close={output.close}
          desktop={!mobile}
        />
        <Activity mode={output.active ? "hidden" : "visible"}>
          <GeometryRevision revision={document.project.revision}>
            <SelectedObjectContext value={selectedObject}>
              <Inspector
                panelRef={inspectorPanel}
                mobile={mobile}
                open={inspectorVisible}
                close={inspector.close}
                onMobilePresenceChange={setMobileInspectorPresent}
                onExitComplete={finishInspectorExit}
              />
            </SelectedObjectContext>
          </GeometryRevision>
        </Activity>
      </div>
      <UnsavedMemos values={unsaved} />
      </ObjectActionsContext>
    </ToastProvider>
  )
}
