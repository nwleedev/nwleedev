import { Image, ImageDown, SlidersHorizontal } from "lucide-react"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import { Activity, useCallback, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react"

import {
  createClipboardSnapshot,
  createMemoText,
  groupContentBounds,
  instantiateClipboardPaste,
  readMemoBodies,
  type ClipboardSnapshot,
  type MemoUpdate,
  type ProjectDocument,
  type Size,
} from "@/entities/project"
import {
  GeometryRevision,
  ImageUpload,
  MemoSession,
  ProjectTitle,
  UnsavedMemos,
  UploadButton,
  UploadTool,
  useEditGroup,
  useEditMemo,
  useEditPlacement,
  useMemoSession,
  usePlacementEditing,
  useReadRevision,
} from "@/features/edit-project"
import { ImageExport, useExportSession } from "@/features/export-image"
import { ProjectDownload } from "@/features/project-archive"
import { IconButton, observeSheetViewport, ToastProvider, useMediaQuery, useMobileLayout } from "@/shared/ui"

import { createCameraStore } from "../model/camera-store"
import { ObjectActionsContext, SelectedObjectContext } from "../model/object-editing"
import {
  clearSelection,
  emptySelection,
  resolvePrimarySelection,
  selectSingle,
  setSelectionIds,
  type SelectionState,
} from "../model/selection"
import { useInspectorPanel } from "../model/use-inspector-panel"
import { CanvasStage } from "./canvas-stage"
import { GroupActionTool, MemoCreateTool, MobileMultiSelectExit, MobilePasteTool } from "./canvas-tools"
import { CompactTools } from "./compact-tools"
import { EditorToolbar } from "./editor-toolbar"
import { Inspector } from "./inspector"
import type { ArrivalRingEntry } from "./overlay-layer"

import "./editor.css"

type EditorProps = { document: ProjectDocument }

type SessionClipboard = {
  snapshot: ClipboardSnapshot
  memoBodies: ReadonlyMap<string, string>
  pasteCount: number
}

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
  const empty = document.placements.length === 0 && document.memos.length === 0
  const exportDisabled = document.placements.length === 0
  const narrow = useMediaQuery("(max-width: 1050px)")
  const short = useMediaQuery("(max-height: 22rem)")
  const compact = !mobile && narrow
  const header = useRef<HTMLElement>(null)
  const fileActions = useRef<HTMLDivElement>(null)
  const canvasArea = useRef<HTMLDivElement>(null)
  const inspectorPanel = useRef<HTMLElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  const stageSizeRef = useRef<Size>({ width: 1280, height: 720 })
  const clipboardRef = useRef<SessionClipboard | undefined>(undefined)
  const [hasClipboard, setHasClipboard] = useState(false)
  const [headerNotices, setHeaderNotices] = useState<HTMLDivElement | null>(null)
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [modeHost, setModeHost] = useState<HTMLDivElement | null>(null)
  const [mobileInspectorPresent, setMobileInspectorPresent] = useState(false)
  const [selection, setSelection] = useState<SelectionState>(emptySelection)
  const [arrivalRects, setArrivalRects] = useState<readonly ArrivalRingEntry[]>([])
  const [arrivalToken, setArrivalToken] = useState(0)
  const handledDeletionFocus = useRef<string | undefined>(undefined)
  const cameraStore = useMemo(() => createCameraStore(), [])
  const editPlacementOps = useEditPlacement()
  const editGroupOps = useEditGroup()
  const editMemoOps = useEditMemo()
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

  const groups = useMemo(() => document.groups ?? [], [document.groups])
  const primaryId = resolvePrimarySelection(selection)
  const selectedGroup = useMemo(
    () => (selection.ids.size === 1 && primaryId ? groups.find(({ id }) => id === primaryId) : undefined),
    [groups, primaryId, selection.ids.size],
  )
  const selectedMemo = useMemo(
    () => (selection.ids.size === 1 && primaryId ? document.memos.find(({ id }) => id === primaryId) : undefined),
    [document.memos, primaryId, selection.ids.size],
  )

  const selectedPlacementIds = useMemo(
    () => document.placements.filter((item) => selection.ids.has(item.id)).map((item) => item.id),
    [document.placements, selection.ids],
  )
  const canCreateGroup = selectedPlacementIds.length >= 2 && !selectedGroup
  const canUngroup = Boolean(selectedGroup)

  const hasDetailTarget = Boolean(placement || selectedGroup || selectedMemo)
  const inspectorOpen = inspector.open && hasDetailTarget
  const inspectorVisible = inspectorOpen && !output.active
  const mobileInspectorOpen = mobile && (inspectorVisible || mobileInspectorPresent)
  const uploadNoticeHost = mobile && (mobileInspectorOpen || short) ? headerNotices : null

  const applySelection = useCallback((next: SelectionState) => {
    setSelection(next)
    const nextPrimary = resolvePrimarySelection(next)
    const nextPlacement = next.ids.size === 1 && nextPrimary
      ? document.placements.find(({ id }) => id === nextPrimary)
      : undefined
    selectPlacement(nextPlacement?.id)
    if (next.ids.size === 0) {
      inspector.closeForEmptySelection()
    }
  }, [document.placements, inspector, selectPlacement])

  const selectAddedPlacement = useCallback((id: string | undefined) => {
    if (!id) return
    setSelection(selectSingle(id))
    selectPlacement(id)
  }, [selectPlacement])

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

  const copySelection = useCallback(() => {
    if (selection.ids.size === 0) return
    const selectedGroups = groups.filter((group) => selection.ids.has(group.id))
    const selectedGroupIdSet = new Set(selectedGroups.map((group) => group.id))
    const selectedPlacements = document.placements.filter(
      (item) => selection.ids.has(item.id) || (item.groupId !== undefined && selectedGroupIdSet.has(item.groupId)),
    )
    const selectedMemos = document.memos.filter((item) => selection.ids.has(item.id))
    const snapshot = createClipboardSnapshot(selectedPlacements, selectedGroups, selectedMemos)
    if (!snapshot) return
    const allBodies = readMemoBodies(document.memoUpdates)
    const memoBodies = new Map<string, string>()
    for (const item of selectedMemos) {
      memoBodies.set(item.id, allBodies.get(item.id) ?? "")
    }
    clipboardRef.current = { snapshot, memoBodies, pasteCount: 0 }
    setHasClipboard(true)
  }, [document.memoUpdates, document.memos, document.placements, groups, selection.ids])

  const pasteClipboard = useCallback(async () => {
    const entry = clipboardRef.current
    if (!entry) return
    const currentView = cameraStore.get()
    const viewportWorld = cameraStore.visibleWorldRect(stageSizeRef.current)
    const result = instantiateClipboardPaste(
      entry.snapshot,
      { placements: document.placements, groups, memos: document.memos },
      viewportWorld,
      entry.pasteCount,
      currentView.scale,
      () => crypto.randomUUID(),
    )
    entry.pasteCount += 1

    const memoUpdates: MemoUpdate[] = []
    for (let index = 0; index < result.memos.length; index += 1) {
      const sourceMemo = entry.snapshot.memos[index]
      const targetMemo = result.memos[index]
      const body = sourceMemo ? (entry.memoBodies.get(sourceMemo.id) ?? "") : ""
      if (!body) continue
      const text = createMemoText()
      try {
        text.replace(0, 0, body)
        const payload = text.takeUpdate()
        if (payload) {
          memoUpdates.push({
            updateId: crypto.randomUUID(),
            memoId: targetMemo.id,
            payload,
          })
        }
      } finally {
        text.destroy()
      }
    }

    const pasted = await editPlacementOps.pasteEntries({
      placements: result.placements,
      groups: result.groups,
      memos: result.memos,
      memoUpdates,
    })

    const pastedGroupIdSet = new Set(pasted.groupIds)
    const nextSelectedIds: string[] = [
      ...pasted.groupIds,
      ...result.placements
        .filter((item) => item.groupId === undefined || !pastedGroupIdSet.has(item.groupId))
        .map((item) => item.id),
      ...pasted.memoIds,
    ]

    if (nextSelectedIds.length > 0) {
      applySelection(setSelectionIds(nextSelectedIds))
      const rings: ArrivalRingEntry[] = []
      for (const group of result.groups) {
        const members = result.placements.filter((item) => item.groupId === group.id)
        const bounds = groupContentBounds(members)
        if (bounds) rings.push({ id: group.id, rect: bounds })
      }
      for (const item of result.placements) {
        if (item.groupId !== undefined && pastedGroupIdSet.has(item.groupId)) continue
        rings.push({ id: item.id, rect: { x: item.x, y: item.y, width: item.width, height: item.height } })
      }
      for (const item of result.memos) {
        rings.push({
          id: item.id,
          rect: { x: item.x ?? 0, y: item.y ?? 0, width: item.width, height: item.height },
        })
      }
      setArrivalRects(rings)
      setArrivalToken((token) => token + 1)
    }
  }, [applySelection, cameraStore, document.memos, document.placements, editPlacementOps, groups])

  const deleteSelection = useCallback(async () => {
    if (selection.ids.size === 0) {
      if (selectedId) return deleteSelectedPlacement()
      return false
    }
    const groupIdsToDelete = groups.filter((group) => selection.ids.has(group.id)).map((group) => group.id)
    const deletedGroupSet = new Set(groupIdsToDelete)
    const placementIdsToDelete = document.placements
      .filter((item) => selection.ids.has(item.id) && (item.groupId === undefined || !deletedGroupSet.has(item.groupId)))
      .map((item) => item.id)
    const memoIdsToDelete = document.memos.filter((item) => selection.ids.has(item.id)).map((item) => item.id)

    let ok = true
    for (const groupId of groupIdsToDelete) {
      const removed = await editGroupOps.deleteGroup(groupId)
      ok = ok && removed
    }
    if (placementIdsToDelete.length === 1 && groupIdsToDelete.length === 0 && memoIdsToDelete.length === 0 && selectedId === placementIdsToDelete[0]) {
      const removed = await deleteSelectedPlacement()
      if (removed) setSelection(clearSelection())
      return removed
    }
    if (placementIdsToDelete.length > 0) {
      const removed = await editPlacementOps.deletePlacements(placementIdsToDelete)
      ok = ok && removed
    }
    if (memoIdsToDelete.length > 0) {
      const removed = await editMemoOps.deleteMemos(memoIdsToDelete)
      ok = ok && removed
    }
    if (ok) {
      applySelection(clearSelection())
      canvasArea.current?.focus({ preventScroll: true })
    }
    return ok
  }, [applySelection, deleteSelectedPlacement, document.memos, document.placements, editGroupOps, editMemoOps, editPlacementOps, groups, selectedId, selection.ids])

  const createGroup = useCallback(async () => {
    if (selectedPlacementIds.length < 2) return
    const groupId = await editGroupOps.createGroup(selectedPlacementIds)
    if (groupId) applySelection(selectSingle(groupId))
  }, [applySelection, editGroupOps, selectedPlacementIds])

  const ungroupSelection = useCallback(async () => {
    if (!selectedGroup) return
    const memberIds = document.placements
      .filter((item) => item.groupId === selectedGroup.id)
      .map((item) => item.id)
    const ok = await editGroupOps.ungroup(selectedGroup.id)
    if (ok) applySelection(memberIds.length > 0 ? setSelectionIds(memberIds) : clearSelection())
  }, [applySelection, document.placements, editGroupOps, selectedGroup])

  const createMemo = useCallback(async () => {
    const visible = cameraStore.visibleWorldRect(stageSizeRef.current)
    const memoId = await editMemoOps.createMemo({
      x: Math.round(visible.x + (visible.width / 2) - 110),
      y: Math.round(visible.y + (visible.height / 2) - 70),
    })
    applySelection(selectSingle(memoId))
  }, [applySelection, cameraStore, editMemoOps])

  const handleStageSizeChange = useCallback((nextSize: Size) => {
    stageSizeRef.current = nextSize
  }, [])

  const clearArrival = useCallback(() => {
    setArrivalRects([])
  }, [])

  const hasWriteNotice = (placementFailed || memoResizeFailed) || (placementDeletionFailed || output.failed)
  const openInspector = inspector.openOnDesktop
  const objectActions = useMemo(() => ({
    deleteSelectedPlacement,
    editPlacement,
    resizeMemo,
    openInspector,
    copySelection,
    pasteClipboard,
    deleteSelection,
    createGroup,
    ungroupSelection,
    createMemo,
  }), [
    copySelection,
    createGroup,
    createMemo,
    deleteSelectedPlacement,
    deleteSelection,
    editPlacement,
    openInspector,
    pasteClipboard,
    resizeMemo,
    ungroupSelection,
  ])
  const selectedObject = useMemo(() => ({
    placement,
    original,
    memo,
    resizeMode,
    selectResizeMode,
    placementDeletionPending,
    selection,
    selectedGroup,
    selectedMemo,
    hasClipboard,
  }), [
    hasClipboard,
    memo,
    original,
    placement,
    placementDeletionPending,
    resizeMode,
    selectResizeMode,
    selectedGroup,
    selectedMemo,
    selection,
  ])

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
        <MemoSession value={session}>
        <header
          className="editor-header"
          ref={header}
          data-export-open={mobileExportOpen}
          data-inspector-open={mobileInspectorOpen}
        >
          <EditorToolbar>
            <div className="editor-document">
              <ProjectTitle key={document.project.id} title={document.project.title} noticeHost={headerNotices} />
            </div>
          </EditorToolbar>
          <div className="editor-file-actions" ref={fileActions} role="group" aria-label="파일 작업">
            <ImageExportTrigger
              active={output.active}
              isDisabled={output.pending || exportDisabled}
              triggerRef={output.trigger}
              onPress={output.toggle}
            />
            <div className="editor-archive-slot">
              <ProjectDownload
                beforeDownload={readReadyRevision}
                menuAnchor={mobile ? fileActions : undefined}
                noticeHost={headerNotices}
              />
            </div>
          </div>
          <div className="editor-header-notices" ref={setHeaderNotices} />
        </header>
        <div className="editor-workspace">
          <ImageUpload onAdded={selectAddedPlacement}>
            <div className="editor-workbench">
              <CanvasStage
                  document={document}
                  cameraStore={cameraStore}
                  canvasArea={canvasArea}
                  mobile={mobile}
                  exportOpen={output.active}
                  viewportGesturesEnabled={!mobileInspectorOpen}
                  topOverlay={header}
                  dock={dock}
                  inspectorPanel={inspectorPanel}
                  zoomHost={zoomHost}
                  modeHost={modeHost}
                  selection={selection}
                  resizeMode={resizeMode}
                  detailOpen={inspectorVisible}
                  arrivalRects={arrivalRects}
                  arrivalToken={arrivalToken}
                  onArrivalComplete={clearArrival}
                  onSelectionChange={applySelection}
                  onModeChange={selectResizeMode}
                  onToggleDetail={inspector.toggle}
                  onUngroupSelection={ungroupSelection}
                  onOpenInspector={openInspector}
                  onDeleteSelection={deleteSelection}
                  onCopy={copySelection}
                  onPaste={pasteClipboard}
                  onStageSizeChange={handleStageSizeChange}
                >
                  {empty && (
                    <div className="editor-empty-canvas">
                      <div className="editor-empty-content">
                        <Image aria-hidden="true" />
                        <p>캔버스에 이미지가 없습니다.</p>
                        <UploadButton />
                      </div>
                    </div>
                  )}
                  {hasWriteNotice && (
                    <div className="editor-write-notices">
                      {placementFailed && <p role="alert">이미지 배치를 저장하지 못했습니다.</p>}
                      {placementDeletionFailed && <p role="alert">객체를 삭제하지 못했습니다.</p>}
                      {memoResizeFailed && <p role="alert">메모 크기를 저장하지 못했습니다.</p>}
                      {output.failed && <p role="alert">편집 내용을 저장하지 못했습니다. 이미지 내보내기를 다시 시도해 주세요.</p>}
                    </div>
                  )}
                </CanvasStage>
              <div className="editor-dock" ref={dock} role="toolbar" aria-label="캔버스 도구 모음" data-compact={compact} data-export-open={mobileExportOpen}>
                {!mobile && <div ref={setZoomHost} className="editor-zoom-slot" />}
                <div className="editor-tools">
                  <UploadTool noticeHost={uploadNoticeHost} />
                  <MemoCreateTool onPress={() => { void createMemo() }} />
                  {canCreateGroup && <GroupActionTool mode="group" onPress={() => { void createGroup() }} />}
                  {canUngroup && <GroupActionTool mode="ungroup" onPress={() => { void ungroupSelection() }} />}
                  {mobile && selection.touchMultiSelect && (
                    <MobileMultiSelectExit onPress={() => applySelection({ ...selection, touchMultiSelect: false })} />
                  )}
                  {mobile && <MobilePasteTool hasClipboard={hasClipboard} onPress={() => { void pasteClipboard() }} />}
                  <CompactTools key={String(compact)} compact={compact} trigger={inspector.compactTrigger}>
                    <div className="editor-mode-slot" ref={setModeHost} />
                    {hasDetailTarget && !output.active && (
                      <IconButton
                        className="editor-properties-trigger"
                        type="button"
                        ref={inspector.trigger}
                        aria-label="상세"
                        aria-expanded={inspector.open}
                        aria-controls="editor-inspector"
                        onPress={inspector.open ? inspector.close : inspector.openPanel}
                      >
                        <SlidersHorizontal aria-hidden="true" />
                        <span className="editor-tool-label">상세</span>
                      </IconButton>
                    )}
                  </CompactTools>
                  {mobile && !mobileInspectorOpen && <div ref={setZoomHost} />}
                </div>
              </div>
            </div>
          </ImageUpload>
          <ImageExport
            key={document.project.id}
            active={output.active}
            document={document}
            close={output.close}
            desktop={!mobile}
          />
          <Activity mode={output.active ? "hidden" : "visible"}>
            <GeometryRevision revision={document.project.revision}>
              <SelectedObjectContext value={selectedObject}>
                <Inspector
                  document={document}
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
        </MemoSession>
      </ObjectActionsContext>
    </ToastProvider>
  )
}
