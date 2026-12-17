import { Image, ImageDown, LoaderCircle, SlidersHorizontal } from "lucide-react"
import {
  Activity,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react"

import {
  createClipboardSnapshot,
  createDetachedMemo,
  createMemoText,
  defaultBorderStyle,
  defaultMemoBackgroundColor,
  groupContentBounds,
  instantiateClipboardPaste,
  nextGroupOrder,
  nextSceneZIndex,
  type BorderStyle,
  type ChangedSize,
  type ClipboardSnapshot,
  type DeleteObjectsInput,
  type GroupLayoutDirection,
  type ImageGroup,
  type MemoUpdate,
  type PlacementGeometry,
  type PlacementResizeMode,
  type ProjectDocument,
  type SceneCommitInput,
  type Size,
} from "@/entities/project"
import {
  createOptimisticStore,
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
  useReadRevision,
} from "@/features/edit-project"
import { ImageExport, useExportSession } from "@/features/export-image"
import { ProjectDownload } from "@/features/project-archive"
import { IconButton, observeSheetViewport, ToastProvider, Tooltip, useMediaQuery, useMobileLayout } from "@/shared/ui"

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
import { useRetainOriginals } from "../model/use-original"
import { handleCanvasStageKeyDown } from "./canvas-keys"
import { CanvasStage } from "./canvas-stage"
import {
  GroupActionTool,
  HideModeTooltipsContext,
  MemoCreateTool,
  MobileCropDock,
  MobileGroupDock,
  MobileImageDock,
  MobileMemoDock,
  MobileMultiDock,
  MobilePasteTool,
} from "./canvas-tools"
import { CompactTools } from "./compact-tools"
import { EditorToolbar } from "./editor-toolbar"
import { Inspector } from "./inspector"
import type { ArrivalRingEntry } from "./overlay-layer"

import "./editor.css"

const memoSpawnHalfWidth = 110
const memoSpawnHalfHeight = 70

type EditorProps = { document: ProjectDocument }

type SessionClipboard = {
  snapshot: ClipboardSnapshot
  memoBodies: ReadonlyMap<string, string>
  pasteCount: number
}

type MobileDockMode = "default" | "image" | "group" | "memo" | "multi" | "crop"

function resolveMobileDockMode(
  hasPlacement: boolean,
  hasGroup: boolean,
  hasMemo: boolean,
  resizeMode: PlacementResizeMode,
  selection: SelectionState,
): MobileDockMode {
  const isCropFocus = (hasPlacement && (resizeMode === "crop")) && (!selection.touchMultiSelect)
  if (isCropFocus) return "crop"
  const isMultiSelect = selection.touchMultiSelect || (selection.ids.size >= 2)
  if (isMultiSelect) return "multi"
  if (hasPlacement) return "image"
  if (hasGroup) return "group"
  if (hasMemo) return "memo"
  return "default"
}

type ImageExportTriggerProps = {
  active: boolean
  pending: boolean
  isDisabled: boolean
  triggerRef: RefObject<HTMLButtonElement | null>
  onPress: () => void
}

function ImageExportTrigger({ active, pending, isDisabled, triggerRef, onPress }: ImageExportTriggerProps) {
  const iconOnlyExport = useMediaQuery("(max-width: 1050px)")
  const tooltipDisabled = isDisabled || (!iconOnlyExport)

  useLayoutEffect(() => {
    const element = triggerRef.current
    if (!element) return
    if (pending) {
      element.setAttribute("aria-busy", "true")
    } else {
      element.removeAttribute("aria-busy")
    }
  }, [pending, triggerRef])

  return (
    <Tooltip label="이미지 내보내기" placement="bottom" isDisabled={tooltipDisabled}>
      <IconButton
        ref={triggerRef}
        className="image-export-trigger"
        type="button"
        aria-label="이미지 내보내기"
        aria-expanded={active}
        isDisabled={isDisabled}
        isPending={pending}
        onPress={onPress}
      >
        {pending ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <ImageDown aria-hidden="true" />}
        <span className="editor-file-label">내보내기</span>
      </IconButton>
    </Tooltip>
  )
}

export function Editor({ document }: EditorProps) {
  const [optimisticStore] = useState(() => createOptimisticStore(document))
  useLayoutEffect(() => {
    optimisticStore.setLoadedDocument(document)
  }, [document, optimisticStore])
  const effectiveDocument = useSyncExternalStore(
    optimisticStore.subscribe,
    optimisticStore.getDocument,
    optimisticStore.getDocument,
  )
  useRetainOriginals(effectiveDocument.assets)

  const mobile = useMobileLayout()
  const empty = (effectiveDocument.placements.length === 0) && (effectiveDocument.memos.length === 0)
  const exportDisabled = effectiveDocument.placements.length === 0
  const narrow = useMediaQuery("(max-width: 1050px)")
  const short = useMediaQuery("(max-height: 22rem)")
  const compact = (!mobile) && narrow
  const header = useRef<HTMLElement>(null)
  const fileActions = useRef<HTMLDivElement>(null)
  const canvasArea = useRef<HTMLDivElement>(null)
  const inspectorPanel = useRef<HTMLElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  const stageSizeRef = useRef<Size>({ width: 1280, height: 720 })
  const clipboardRef = useRef<SessionClipboard | undefined>(undefined)
  const selectionRef = useRef<SelectionState>(emptySelection)
  const deletionInProgressRef = useRef<string | undefined>(undefined)
  const pendingDeletionFocusRef = useRef(false)
  const [hasClipboard, setHasClipboard] = useState(false)
  const [clipboardCount, setClipboardCount] = useState(0)
  const [headerNotices, setHeaderNotices] = useState<HTMLDivElement | null>(null)
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [modeHost, setModeHost] = useState<HTMLDivElement | null>(null)
  const [mobileInspectorPresent, setMobileInspectorPresent] = useState(false)
  const [selection, setSelection] = useState<SelectionState>(emptySelection)
  const [cropTarget, setCropTarget] = useState<string>()
  const [placementDeletionPending, setPlacementDeletionPending] = useState(false)
  const [placementDeletionFailed, setPlacementDeletionFailed] = useState(false)
  const [placementFailed, setPlacementFailed] = useState(false)
  const [memoResizeFailed, setMemoResizeFailed] = useState(false)
  const [arrivalRects, setArrivalRects] = useState<readonly ArrivalRingEntry[]>([])
  const [arrivalToken, setArrivalToken] = useState(0)
  const cameraStore = useMemo(() => createCameraStore(), [])
  const editPlacementOps = useEditPlacement()
  const editGroupOps = useEditGroup()
  const editMemoOps = useEditMemo()
  const inspector = useInspectorPanel(mobile, canvasArea)
  const { closeForEmptySelection, openPanel, restoreFocus } = inspector
  const { unsaved, session, flushMemos, readLiveMemoBodies } = useMemoSession(effectiveDocument.memoUpdates)
  const readSavedRevision = useReadRevision()
  const output = useExportSession(effectiveDocument.project.revision, readReadyRevision)
  const mobileExportOpen = mobile && output.active

  useLayoutEffect(() => {
    selectionRef.current = selection
  }, [selection])

  const groups = useMemo(() => effectiveDocument.groups ?? [], [effectiveDocument.groups])
  const primaryId = resolvePrimarySelection(selection)
  const singleId = selection.ids.size === 1 ? primaryId : undefined
  const placement = useMemo(
    () => (singleId ? effectiveDocument.placements.find(({ id }) => id === singleId) : undefined),
    [effectiveDocument.placements, singleId],
  )
  const selectedId = placement?.id
  const original = useMemo(
    () => (placement ? effectiveDocument.assets.find(({ id }) => id === placement.assetId) : undefined),
    [effectiveDocument.assets, placement],
  )
  const memo = useMemo(
    () => (selectedId ? effectiveDocument.memos.find(({ placementId }) => placementId === selectedId) : undefined),
    [effectiveDocument.memos, selectedId],
  )
  const selectedGroup = useMemo(
    () => (singleId ? groups.find(({ id }) => id === singleId) : undefined),
    [groups, singleId],
  )
  const selectedMemo = useMemo(
    () => (singleId ? effectiveDocument.memos.find(({ id }) => id === singleId) : undefined),
    [effectiveDocument.memos, singleId],
  )

  const cropActive = Boolean(placement) && (cropTarget === selectedId)
  const savedResizeMode: PlacementResizeMode = placement?.keepRatio === false ? "free" : "ratio"
  const resizeMode: PlacementResizeMode = cropActive ? "crop" : savedResizeMode

  const selectedPlacementIds = useMemo(
    () => effectiveDocument.placements.filter((item) => selection.ids.has(item.id)).map((item) => item.id),
    [effectiveDocument.placements, selection.ids],
  )
  const canCreateGroup = (selectedPlacementIds.length >= 2) && (!selectedGroup)
  const canUngroup = Boolean(selectedGroup)

  const hasDetailTarget = Boolean(placement || selectedGroup) || Boolean(selectedMemo)
  const inspectorOpen = inspector.open && hasDetailTarget
  const inspectorVisible = inspectorOpen && (!output.active)
  const mobileInspectorOpen = mobile && (inspectorVisible || mobileInspectorPresent)
  const uploadNoticeHost = (mobile && (mobileInspectorOpen || short)) ? headerNotices : null
  const hasOriginalTarget = Boolean(placement) && Boolean(original)
  const matchesOriginalWidth = placement?.width === original?.originalWidth
  const matchesOriginalHeight = placement?.height === original?.originalHeight
  const matchesOriginalDimensions = matchesOriginalWidth && matchesOriginalHeight
  const hasNoCrop = placement?.crop === undefined
  const isSelectedOriginalSize = hasOriginalTarget && (hasNoCrop && matchesOriginalDimensions)
  const mobileDockMode = resolveMobileDockMode(
    placement !== undefined,
    selectedGroup !== undefined,
    selectedMemo !== undefined,
    resizeMode,
    selection,
  )
  const mobileHasClipboard = mobile && hasClipboard
  const mobilePasteAllowed = (!mobileInspectorOpen) && (mobileDockMode !== "crop")
  const mobilePasteReady = mobileHasClipboard && mobilePasteAllowed
  const mobileGroupTarget = mobileDockMode === "group" ? selectedGroup : undefined
  const mobileMemoTarget = mobileDockMode === "memo" ? selectedMemo : undefined
  const showDesktopDetailTrigger = hasDetailTarget && (!output.active)

  const applySelection = useCallback((next: SelectionState) => {
    selectionRef.current = next
    setSelection(next)
    const nextPrimary = resolvePrimarySelection(next)
    const nextSingleId = next.ids.size === 1 ? nextPrimary : undefined
    setCropTarget((current) => (current === nextSingleId ? current : undefined))
    optimisticStore.clearDrafts()
    if (next.ids.size === 0) {
      closeForEmptySelection()
    }
  }, [closeForEmptySelection, optimisticStore])

  const selectAddedPlacement = useCallback((id: string | undefined) => {
    if (!id) return
    applySelection(selectSingle(id))
  }, [applySelection])

  const finishInspectorExit = useCallback(() => {
    if (pendingDeletionFocusRef.current) {
      pendingDeletionFocusRef.current = false
      if (selectionRef.current.ids.size === 0) {
        canvasArea.current?.focus({ preventScroll: true })
      }
      return
    }
    restoreFocus()
  }, [restoreFocus])

  useLayoutEffect(() => {
    if (inspectorVisible && (!mobile)) return observeSheetViewport(inspectorPanel.current)?.unsubscribe
  }, [inspectorVisible, mobile])

  const editPlacement = useCallback(async (id: string, change: PlacementGeometry): Promise<number | false> => {
    const mutationId = optimisticStore.beginMutation({ kind: "updatePlacement", id, change })
    try {
      const revision = await editPlacementOps.updatePlacement(id, change)
      optimisticStore.commitMutation(mutationId, revision)
      setPlacementFailed(false)
      return revision ?? false
    } catch {
      optimisticStore.rollbackMutation(mutationId)
      setPlacementFailed(true)
      return false
    }
  }, [editPlacementOps, optimisticStore])

  const resizeMemo = useCallback(async (id: string, size: ChangedSize): Promise<number | false> => {
    const mutationId = optimisticStore.beginMutation({ kind: "updateMemoSize", id, size })
    try {
      const revision = await editMemoOps.updateMemoSize(id, size)
      optimisticStore.commitMutation(mutationId, revision)
      setMemoResizeFailed(false)
      return revision ?? false
    } catch {
      optimisticStore.rollbackMutation(mutationId)
      setMemoResizeFailed(true)
      return false
    }
  }, [editMemoOps, optimisticStore])

  const selectResizeMode = useCallback(async (mode: PlacementResizeMode) => {
    if (!selectedId) return
    if (mode === "crop") {
      setCropTarget(selectedId)
      return
    }
    setCropTarget(undefined)
    await editPlacement(selectedId, { kind: "ratio", keepRatio: mode === "ratio" })
  }, [editPlacement, selectedId])

  const resetSelectedPlacement = useCallback(async () => {
    if ((!placement) || (!original)) return
    await editPlacement(placement.id, {
      kind: "restore",
      size: { width: original.originalWidth, height: original.originalHeight },
    })
  }, [editPlacement, original, placement])

  const commitScene = useCallback(async (changes: SceneCommitInput): Promise<number | undefined> => {
    const hasPlacements = (changes.placements?.length ?? 0) > 0
    const hasGroupResizes = (changes.groupResizes?.length ?? 0) > 0
    const hasMemoMoves = (changes.memoMoves?.length ?? 0) > 0
    const hasMemoSizes = (changes.memoSizes?.length ?? 0) > 0
    const hasObjectChanges = hasPlacements || hasGroupResizes
    const hasMemoChanges = hasMemoMoves || hasMemoSizes
    if ((!hasObjectChanges) && (!hasMemoChanges)) return undefined

    const previousDoc = optimisticStore.getDocument()
    const mutationId = optimisticStore.beginMutation({ kind: "commitScene", changes })
    try {
      let revision: number | undefined
      if (editPlacementOps.commitScene) {
        revision = await editPlacementOps.commitScene(changes)
      } else {
        for (const resize of changes.groupResizes ?? []) {
          revision = (await editGroupOps.resizeGroup(resize.groupId, resize.members)) ?? revision
        }
        const placementList = changes.placements ?? []
        if (placementList.length === 1) {
          const only = placementList[0]
          revision = (await editPlacementOps.updatePlacement(only.id, only.change)) ?? revision
        } else if (placementList.length > 1) {
          revision = (await editPlacementOps.updatePlacementsBatch(placementList)) ?? revision
        }
        for (const move of changes.memoMoves ?? []) {
          revision = (await editMemoOps.moveMemo(move.id, move.x, move.y)) ?? revision
        }
        for (const size of changes.memoSizes ?? []) {
          const previousMemo = previousDoc.memos.find((item) => item.id === size.id)
          const hasX = (size.x !== undefined) && (previousMemo?.x !== undefined)
          const hasY = (size.y !== undefined) && (previousMemo?.y !== undefined)
          const dx = hasX ? ((size.x ?? 0) - (previousMemo?.x ?? 0)) : 0
          const dy = hasY ? ((size.y ?? 0) - (previousMemo?.y ?? 0)) : 0
          revision = (await editMemoOps.updateMemoSize(size.id, {
            width: size.width,
            height: size.height,
            dx,
            dy,
          })) ?? revision
        }
      }
      optimisticStore.commitMutation(mutationId, revision)
      if (hasObjectChanges) setPlacementFailed(false)
      if (hasMemoSizes) setMemoResizeFailed(false)
      return revision
    } catch {
      optimisticStore.rollbackMutation(mutationId)
      if (hasObjectChanges) setPlacementFailed(true)
      if (hasMemoSizes) setMemoResizeFailed(true)
      return undefined
    }
  }, [editGroupOps, editMemoOps, editPlacementOps, optimisticStore])

  const savePlacementLabel = useCallback(async (id: string, label: string): Promise<void> => {
    const mutationId = optimisticStore.beginMutation({ kind: "updatePlacementLabel", id, label })
    try {
      const revision = await editPlacementOps.updateLabel(id, label)
      optimisticStore.commitMutation(mutationId, typeof revision === "number" ? revision : undefined)
      setPlacementFailed(false)
    } catch (error) {
      optimisticStore.rollbackMutation(mutationId)
      setPlacementFailed(true)
      throw error
    }
  }, [editPlacementOps, optimisticStore])

  const savePlacementBorder = useCallback(async (id: string, border: BorderStyle): Promise<void> => {
    optimisticStore.setDraft(`placement-border:${id}`, undefined)
    const mutationId = optimisticStore.beginMutation({ kind: "updatePlacementBorder", id, border })
    try {
      const revision = await editPlacementOps.updateBorder(id, border)
      optimisticStore.commitMutation(mutationId, typeof revision === "number" ? revision : undefined)
    } catch (error) {
      optimisticStore.rollbackMutation(mutationId)
      throw error
    }
  }, [editPlacementOps, optimisticStore])

  const previewPlacementBorderColor = useCallback((id: string, hex: string | undefined) => {
    optimisticStore.setDraft(
      `placement-border:${id}`,
      hex === undefined ? undefined : { kind: "placementBorderColor", id, color: hex },
    )
  }, [optimisticStore])

  const saveGroupLabel = useCallback(async (groupId: string, label: string): Promise<void> => {
    const mutationId = optimisticStore.beginMutation({ kind: "updateGroupLabel", groupId, label })
    try {
      const revision = await editGroupOps.updateGroupLabel(groupId, label)
      optimisticStore.commitMutation(mutationId, typeof revision === "number" ? revision : undefined)
      setPlacementFailed(false)
    } catch (error) {
      optimisticStore.rollbackMutation(mutationId)
      setPlacementFailed(true)
      throw error
    }
  }, [editGroupOps, optimisticStore])

  const saveGroupBorder = useCallback(async (groupId: string, border: BorderStyle): Promise<void> => {
    optimisticStore.setDraft(`group-border:${groupId}`, undefined)
    const mutationId = optimisticStore.beginMutation({ kind: "updateGroupBorder", groupId, border })
    try {
      const revision = await editGroupOps.updateGroupBorder(groupId, border)
      optimisticStore.commitMutation(mutationId, typeof revision === "number" ? revision : undefined)
    } catch (error) {
      optimisticStore.rollbackMutation(mutationId)
      throw error
    }
  }, [editGroupOps, optimisticStore])

  const previewGroupBorderColor = useCallback((groupId: string, hex: string | undefined) => {
    optimisticStore.setDraft(
      `group-border:${groupId}`,
      hex === undefined ? undefined : { kind: "groupBorderColor", id: groupId, color: hex },
    )
  }, [optimisticStore])

  const arrangeSelectedGroup = useCallback(async (
    groupId: string,
    direction: GroupLayoutDirection,
  ): Promise<void> => {
    const mutationId = optimisticStore.beginMutation({ kind: "arrangeGroup", groupId, direction })
    try {
      const revision = await editGroupOps.arrangeGroup(groupId, direction)
      optimisticStore.commitMutation(mutationId, typeof revision === "number" ? revision : undefined)
      setPlacementFailed(false)
    } catch {
      optimisticStore.rollbackMutation(mutationId)
      setPlacementFailed(true)
    }
  }, [editGroupOps, optimisticStore])

  const saveMemoFontSize = useCallback(async (memoId: string, fontSize: number): Promise<void> => {
    const mutationId = optimisticStore.beginMutation({ kind: "updateMemoFontSize", id: memoId, fontSize })
    try {
      const revision = await editMemoOps.updateMemoFontSize(memoId, fontSize)
      optimisticStore.commitMutation(mutationId, typeof revision === "number" ? revision : undefined)
      setPlacementFailed(false)
    } catch (error) {
      optimisticStore.rollbackMutation(mutationId)
      setPlacementFailed(true)
      throw error
    }
  }, [editMemoOps, optimisticStore])

  const saveMemoBackgroundColor = useCallback(async (memoId: string, hex: string): Promise<void> => {
    optimisticStore.setDraft(`memo-background:${memoId}`, undefined)
    const mutationId = optimisticStore.beginMutation({
      kind: "updateMemoBackgroundColor",
      id: memoId,
      backgroundColor: hex,
    })
    try {
      const revision = await editMemoOps.updateMemoBackgroundColor(memoId, hex)
      optimisticStore.commitMutation(mutationId, typeof revision === "number" ? revision : undefined)
    } catch (error) {
      optimisticStore.rollbackMutation(mutationId)
      throw error
    }
  }, [editMemoOps, optimisticStore])

  const previewMemoBackgroundColor = useCallback((memoId: string, hex: string | undefined) => {
    optimisticStore.setDraft(
      `memo-background:${memoId}`,
      hex === undefined ? undefined : { kind: "memoBackgroundColor", id: memoId, color: hex },
    )
  }, [optimisticStore])

  const performDeleteObjects = useCallback(async (targets: DeleteObjectsInput): Promise<boolean> => {
    const groupIds = targets.groupIds ?? []
    const placementIds = targets.placementIds ?? []
    const memoIds = targets.memoIds ?? []
    const hasGroupsOrPlacements = (groupIds.length > 0) || (placementIds.length > 0)
    if ((!hasGroupsOrPlacements) && (memoIds.length === 0)) return false

    const previousSelection = selectionRef.current
    const wasInspectorOpen = inspector.open
    const baseRevision = optimisticStore.getDocument().project.revision
    const mutationId = optimisticStore.beginMutation({ kind: "deleteObjects", targets })
    applySelection(clearSelection())
    setPlacementDeletionFailed(false)

    const shouldDeferFocus = mobile && Boolean(inspectorPanel.current)
    if (shouldDeferFocus) {
      pendingDeletionFocusRef.current = true
    } else {
      canvasArea.current?.focus({ preventScroll: true })
    }

    try {
      if (editPlacementOps.deleteObjects) {
        const revision = await editPlacementOps.deleteObjects(targets)
        optimisticStore.commitMutation(mutationId, revision)
        return true
      }
      let ok = true
      for (const groupId of groupIds) {
        const removed = await editGroupOps.deleteGroup(groupId)
        ok = ok && removed
      }
      if (placementIds.length === 1) {
        const removed = await editPlacementOps.deletePlacement(placementIds[0])
        ok = ok && removed
      } else if (placementIds.length > 1) {
        const removed = await editPlacementOps.deletePlacements(placementIds)
        ok = ok && removed
      }
      if (memoIds.length > 0) {
        const removed = await editMemoOps.deleteMemos(memoIds)
        ok = ok && removed
      }
      if (!ok) {
        optimisticStore.rollbackMutation(mutationId)
        applySelection(previousSelection)
        if (wasInspectorOpen) openPanel()
        pendingDeletionFocusRef.current = false
        return false
      }
      optimisticStore.commitMutation(mutationId, baseRevision + 1)
      return true
    } catch {
      optimisticStore.rollbackMutation(mutationId)
      applySelection(previousSelection)
      if (wasInspectorOpen) openPanel()
      pendingDeletionFocusRef.current = false
      setPlacementDeletionFailed(true)
      return false
    }
  }, [applySelection, editGroupOps, editMemoOps, editPlacementOps, inspector.open, mobile, openPanel, optimisticStore])

  const deleteSelectedPlacement = useCallback(async (): Promise<boolean> => {
    const placementId = selectedId
    if ((!placementId) || (deletionInProgressRef.current !== undefined)) return false
    deletionInProgressRef.current = placementId
    setPlacementDeletionPending(true)
    try {
      return await performDeleteObjects({ placementIds: [placementId] })
    } finally {
      deletionInProgressRef.current = undefined
      setPlacementDeletionPending(false)
    }
  }, [performDeleteObjects, selectedId])

  const deleteSelection = useCallback(async (): Promise<boolean> => {
    const activeSelection = selectionRef.current
    if (activeSelection.ids.size === 0) {
      if (selectedId) return deleteSelectedPlacement()
      return false
    }
    const currentDoc = optimisticStore.getDocument()
    const currentGroups = currentDoc.groups ?? []
    const groupIdsToDelete = currentGroups
      .filter((group) => activeSelection.ids.has(group.id))
      .map((group) => group.id)
    const deletedGroupSet = new Set(groupIdsToDelete)
    const placementIdsToDelete = currentDoc.placements
      .filter((item) => {
        if (!activeSelection.ids.has(item.id)) return false
        return (item.groupId === undefined) || (!deletedGroupSet.has(item.groupId))
      })
      .map((item) => item.id)
    const memoIdsToDelete = currentDoc.memos
      .filter((item) => activeSelection.ids.has(item.id))
      .map((item) => item.id)

    const isSingleSelectedPlacement =
      (placementIdsToDelete.length === 1) && (groupIdsToDelete.length === 0)
    const onlySelectedPlacement =
      isSingleSelectedPlacement && ((memoIdsToDelete.length === 0) && (selectedId === placementIdsToDelete[0]))
    if (onlySelectedPlacement) {
      return deleteSelectedPlacement()
    }

    return performDeleteObjects({
      groupIds: groupIdsToDelete,
      placementIds: placementIdsToDelete,
      memoIds: memoIdsToDelete,
    })
  }, [deleteSelectedPlacement, optimisticStore, performDeleteObjects, selectedId])

  const copySelection = useCallback(() => {
    const activeSelection = selectionRef.current
    if (activeSelection.ids.size === 0) return
    const currentDoc = optimisticStore.getDocument()
    const currentGroups = currentDoc.groups ?? []
    const selectedGroups = currentGroups.filter((group) => activeSelection.ids.has(group.id))
    const selectedGroupIdSet = new Set(selectedGroups.map((group) => group.id))
    const selectedPlacements = currentDoc.placements.filter((item) => {
      const inSelectedGroup = (item.groupId !== undefined) && selectedGroupIdSet.has(item.groupId)
      return activeSelection.ids.has(item.id) || inSelectedGroup
    })
    const selectedMemos = currentDoc.memos.filter((item) => activeSelection.ids.has(item.id))
    const snapshot = createClipboardSnapshot(selectedPlacements, selectedGroups, selectedMemos)
    if (!snapshot) return
    const allBodies = readLiveMemoBodies(currentDoc.memoUpdates)
    const memoBodies = new Map<string, string>()
    for (const item of selectedMemos) {
      memoBodies.set(item.id, allBodies.get(item.id) ?? "")
    }
    const snapshotGroupIds = new Set(snapshot.groups.map((group) => group.id))
    const ungroupedPlacementsCount = snapshot.placements.filter(
      (item) => (item.groupId === undefined) || (!snapshotGroupIds.has(item.groupId)),
    ).length
    const copiedObjectsCount = (snapshot.groups.length + ungroupedPlacementsCount) + snapshot.memos.length
    clipboardRef.current = { snapshot, memoBodies, pasteCount: 0 }
    setHasClipboard(true)
    setClipboardCount(copiedObjectsCount)
  }, [optimisticStore, readLiveMemoBodies])

  const clearClipboard = useCallback(() => {
    clipboardRef.current = undefined
    setHasClipboard(false)
    setClipboardCount(0)
  }, [])

  const pasteClipboard = useCallback(async () => {
    const entry = clipboardRef.current
    if (!entry) return
    const currentDoc = optimisticStore.getDocument()
    const currentGroups = currentDoc.groups ?? []
    const currentView = cameraStore.get()
    const viewportWorld = cameraStore.visibleWorldRect(stageSizeRef.current)
    const result = instantiateClipboardPaste(
      entry.snapshot,
      { placements: currentDoc.placements, groups: currentGroups, memos: currentDoc.memos },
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

    const pastedGroupIds = result.groups.map((group) => group.id)
    const pastedGroupIdSet = new Set(pastedGroupIds)
    const nextSelectedIds: string[] = [
      ...pastedGroupIds,
      ...result.placements
        .filter((item) => (item.groupId === undefined) || (!pastedGroupIdSet.has(item.groupId)))
        .map((item) => item.id),
      ...result.memos.map((item) => item.id),
    ]

    const rings: ArrivalRingEntry[] = []
    for (const group of result.groups) {
      const members = result.placements.filter((item) => item.groupId === group.id)
      const bounds = groupContentBounds(members)
      if (bounds) rings.push({ id: group.id, rect: bounds })
    }
    for (const item of result.placements) {
      if ((item.groupId !== undefined) && pastedGroupIdSet.has(item.groupId)) continue
      rings.push({ id: item.id, rect: { x: item.x, y: item.y, width: item.width, height: item.height } })
    }
    for (const item of result.memos) {
      rings.push({
        id: item.id,
        rect: { x: item.x ?? 0, y: item.y ?? 0, width: item.width, height: item.height },
      })
    }

    const previousSelection = selectionRef.current
    const mutationId = optimisticStore.beginMutation({
      kind: "pasteEntries",
      placements: result.placements,
      groups: result.groups,
      memos: result.memos,
      memoUpdates,
    })

    if (nextSelectedIds.length > 0) {
      applySelection(setSelectionIds(nextSelectedIds))
      setArrivalRects(rings)
      setArrivalToken((token) => token + 1)
    }

    try {
      const pasted = await editPlacementOps.pasteEntries({
        placements: result.placements,
        groups: result.groups,
        memos: result.memos,
        memoUpdates,
      })
      optimisticStore.commitMutation(mutationId, pasted.revision)
      setPlacementFailed(false)
    } catch {
      optimisticStore.rollbackMutation(mutationId)
      applySelection(previousSelection)
      setArrivalRects([])
      setPlacementFailed(true)
    }
  }, [applySelection, cameraStore, editPlacementOps, optimisticStore])

  const createGroup = useCallback(async () => {
    const currentDoc = optimisticStore.getDocument()
    const activeIds = selectionRef.current.ids
    const placementIds = currentDoc.placements
      .filter((item) => activeIds.has(item.id))
      .map((item) => item.id)
    if (placementIds.length < 2) return

    const groupId = crypto.randomUUID()
    const currentGroups = currentDoc.groups ?? []
    const group: ImageGroup = {
      id: groupId,
      projectId: currentDoc.project.id,
      order: nextGroupOrder(currentGroups),
      border: { ...defaultBorderStyle },
      zIndex: nextSceneZIndex(currentDoc.placements, currentGroups, currentDoc.memos),
    }

    const previousSelection = selectionRef.current
    const baseRevision = currentDoc.project.revision
    const mutationId = optimisticStore.beginMutation({ kind: "createGroup", group, placementIds })
    applySelection(selectSingle(groupId))

    try {
      const createdId = await editGroupOps.createGroup(placementIds, groupId)
      if (!createdId) {
        optimisticStore.rollbackMutation(mutationId)
        applySelection(previousSelection)
        return
      }
      if (createdId !== groupId) {
        optimisticStore.rollbackMutation(mutationId)
        applySelection(selectSingle(createdId))
        return
      }
      optimisticStore.commitMutation(mutationId, baseRevision + 1)
      setPlacementFailed(false)
    } catch {
      optimisticStore.rollbackMutation(mutationId)
      applySelection(previousSelection)
      setPlacementFailed(true)
    }
  }, [applySelection, editGroupOps, optimisticStore])

  const ungroupSelection = useCallback(async () => {
    if (!selectedGroup) return
    const groupId = selectedGroup.id
    const currentDoc = optimisticStore.getDocument()
    const memberIds = currentDoc.placements
      .filter((item) => item.groupId === groupId)
      .map((item) => item.id)
    const previousSelection = selectionRef.current
    const baseRevision = currentDoc.project.revision
    const mutationId = optimisticStore.beginMutation({ kind: "ungroup", groupId })
    applySelection(memberIds.length > 0 ? setSelectionIds(memberIds) : clearSelection())

    try {
      const ok = await editGroupOps.ungroup(groupId)
      if (!ok) {
        optimisticStore.rollbackMutation(mutationId)
        applySelection(previousSelection)
        return
      }
      optimisticStore.commitMutation(mutationId, baseRevision + 1)
      setPlacementFailed(false)
    } catch {
      optimisticStore.rollbackMutation(mutationId)
      applySelection(previousSelection)
      setPlacementFailed(true)
    }
  }, [applySelection, editGroupOps, optimisticStore, selectedGroup])

  const createMemo = useCallback(async () => {
    const currentDoc = optimisticStore.getDocument()
    const visible = cameraStore.visibleWorldRect(stageSizeRef.current)
    const position = {
      x: Math.round((visible.x + (visible.width / 2)) - memoSpawnHalfWidth),
      y: Math.round((visible.y + (visible.height / 2)) - memoSpawnHalfHeight),
    }
    const memoId = crypto.randomUUID()
    const zIndex = nextSceneZIndex(currentDoc.placements, currentDoc.groups ?? [], currentDoc.memos)
    const newMemo = createDetachedMemo(memoId, currentDoc.project.id, position, zIndex)
    const previousSelection = selectionRef.current
    const baseRevision = currentDoc.project.revision
    const mutationId = optimisticStore.beginMutation({ kind: "createMemo", memo: newMemo })
    applySelection(selectSingle(memoId))

    try {
      const createdId = await editMemoOps.createMemo(position, memoId)
      if (createdId !== memoId) {
        optimisticStore.rollbackMutation(mutationId)
        applySelection(selectSingle(createdId))
        return
      }
      optimisticStore.commitMutation(mutationId, baseRevision + 1)
      setPlacementFailed(false)
    } catch {
      optimisticStore.rollbackMutation(mutationId)
      applySelection(previousSelection)
      setPlacementFailed(true)
    }
  }, [applySelection, cameraStore, editMemoOps, optimisticStore])

  const handleStageSizeChange = useCallback((nextSize: Size) => {
    stageSizeRef.current = nextSize
  }, [])

  const clearArrival = useCallback(() => {
    setArrivalRects([])
  }, [])

  const handleEditorKeyDown = useCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    const hasSelection = selectionRef.current.ids.size > 0
    handleCanvasStageKeyDown(event, {
      disabled: output.active,
      onDeleteSelection: hasSelection ? () => { void deleteSelection() } : undefined,
      onCopy: hasSelection ? copySelection : undefined,
      onPaste: () => { void pasteClipboard() },
    })
  }, [copySelection, deleteSelection, output.active, pasteClipboard])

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
            onKeyDown={handleEditorKeyDown}
          >
            <EditorToolbar>
              <div className="editor-document">
                <ProjectTitle
                  key={effectiveDocument.project.id}
                  title={effectiveDocument.project.title}
                  noticeHost={headerNotices}
                />
              </div>
            </EditorToolbar>
            <div className="editor-file-actions" ref={fileActions} role="group" aria-label="파일 작업">
              <ImageExportTrigger
                active={output.active}
                pending={output.pending}
                isDisabled={exportDisabled || output.pending}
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
          <div className="editor-workspace" onKeyDown={handleEditorKeyDown}>
            <ImageUpload onAdded={selectAddedPlacement}>
              <div className="editor-workbench">
                <HideModeTooltipsContext value={compact}>
                  <CanvasStage
                    document={effectiveDocument}
                    getLatestDocument={optimisticStore.getDocument}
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
                    onCommitScene={commitScene}
                    onSavePlacementBorder={savePlacementBorder}
                    onPreviewPlacementBorderColor={previewPlacementBorderColor}
                    onSaveGroupBorder={saveGroupBorder}
                    onPreviewGroupBorderColor={previewGroupBorderColor}
                    onArrangeGroup={arrangeSelectedGroup}
                    onSaveMemoBackgroundColor={saveMemoBackgroundColor}
                    onPreviewMemoBackgroundColor={previewMemoBackgroundColor}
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
                </HideModeTooltipsContext>
                <div
                  className="editor-dock"
                  ref={dock}
                  role="toolbar"
                  aria-label="캔버스 도구 모음"
                  data-compact={compact}
                  data-export-open={mobileExportOpen}
                  data-mobile-dock={mobile ? mobileDockMode : undefined}
                  data-sheet-open={mobileInspectorOpen ? "true" : undefined}
                  data-paste-ready={mobilePasteReady ? "true" : undefined}
                >
                  {!mobile && <div ref={setZoomHost} className="editor-zoom-slot" />}
                  {!mobile && (
                    <div className="editor-tools">
                      <UploadTool noticeHost={uploadNoticeHost} iconOnly={compact} />
                      <MemoCreateTool onPress={() => { void createMemo() }} />
                      {canCreateGroup && <GroupActionTool mode="group" onPress={() => { void createGroup() }} />}
                      {canUngroup && <GroupActionTool mode="ungroup" onPress={() => { void ungroupSelection() }} />}
                      <CompactTools key={String(compact)} compact={compact} trigger={inspector.compactTrigger}>
                        <div className="editor-mode-slot" ref={setModeHost} />
                        {showDesktopDetailTrigger && (
                          <Tooltip label="상세" isDisabled={compact}>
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
                          </Tooltip>
                        )}
                      </CompactTools>
                    </div>
                  )}
                  {mobile && (
                    <div className="editor-mobile-dock-stack">
                      {mobilePasteReady && (
                        <MobilePasteTool
                          count={clipboardCount}
                          onPress={() => { void pasteClipboard() }}
                          onClear={clearClipboard}
                        />
                      )}
                      {(mobileDockMode === "default") && (
                        <div className="editor-tools">
                          <UploadTool noticeHost={uploadNoticeHost} iconOnly={compact} />
                          <MemoCreateTool onPress={() => { void createMemo() }} />
                          <div className="editor-mode-slot" ref={setModeHost} />
                          {(!mobileInspectorOpen) && <div ref={setZoomHost} />}
                        </div>
                      )}
                      {(mobileDockMode === "image") && (
                        <MobileImageDock
                          detailTriggerRef={inspector.trigger}
                          detailOpen={inspector.open}
                          onCrop={() => { void selectResizeMode("crop") }}
                          onToggleDetail={inspector.open ? inspector.close : inspector.openPanel}
                          onCopy={copySelection}
                          onDelete={() => { void deleteSelection() }}
                          onDeselect={() => applySelection(emptySelection)}
                        />
                      )}
                      {mobileGroupTarget && (
                        <MobileGroupDock
                          detailTriggerRef={inspector.trigger}
                          detailOpen={inspector.open}
                          onArrange={(direction) => { void arrangeSelectedGroup(mobileGroupTarget.id, direction) }}
                          onToggleDetail={inspector.open ? inspector.close : inspector.openPanel}
                          onUngroup={() => { void ungroupSelection() }}
                          onCopy={copySelection}
                          onDeselect={() => applySelection(emptySelection)}
                        />
                      )}
                      {mobileMemoTarget && (
                        <MobileMemoDock
                          backgroundColor={mobileMemoTarget.backgroundColor ?? defaultMemoBackgroundColor}
                          detailTriggerRef={inspector.trigger}
                          detailOpen={inspector.open}
                          onOpenColor={inspector.openPanel}
                          onToggleDetail={inspector.open ? inspector.close : inspector.openPanel}
                          onCopy={copySelection}
                          onDelete={() => { void deleteSelection() }}
                          onDeselect={() => applySelection(emptySelection)}
                        />
                      )}
                      {(mobileDockMode === "multi") && (
                        <MobileMultiDock
                          count={selection.ids.size}
                          canCreateGroup={canCreateGroup}
                          onGroup={() => { void createGroup() }}
                          onCopy={copySelection}
                          onDelete={() => { void deleteSelection() }}
                          onExit={() => applySelection(emptySelection)}
                        />
                      )}
                      {(mobileDockMode === "crop") && (
                        <MobileCropDock
                          isOriginalSize={isSelectedOriginalSize}
                          onReset={() => { void resetSelectedPlacement() }}
                          onCancel={() => { void selectResizeMode("ratio") }}
                          onApply={() => { void selectResizeMode("ratio") }}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            </ImageUpload>
            <ImageExport
              key={effectiveDocument.project.id}
              active={output.active}
              document={effectiveDocument}
              close={output.close}
              desktop={!mobile}
            />
            <Activity mode={output.active ? "hidden" : "visible"}>
              <SelectedObjectContext value={selectedObject}>
                <Inspector
                  document={effectiveDocument}
                  panelRef={inspectorPanel}
                  mobile={mobile}
                  open={inspectorVisible}
                  close={inspector.close}
                  onMobilePresenceChange={setMobileInspectorPresent}
                  onExitComplete={finishInspectorExit}
                  onSavePlacementLabel={savePlacementLabel}
                  onSavePlacementBorder={savePlacementBorder}
                  onPreviewPlacementBorderColor={previewPlacementBorderColor}
                  onSaveGroupLabel={saveGroupLabel}
                  onSaveGroupBorder={saveGroupBorder}
                  onPreviewGroupBorderColor={previewGroupBorderColor}
                  onArrangeGroup={arrangeSelectedGroup}
                  onSaveMemoFontSize={saveMemoFontSize}
                  onSaveMemoBackgroundColor={saveMemoBackgroundColor}
                  onPreviewMemoBackgroundColor={previewMemoBackgroundColor}
                />
              </SelectedObjectContext>
            </Activity>
          </div>
          <UnsavedMemos values={unsaved} />
        </MemoSession>
      </ObjectActionsContext>
    </ToastProvider>
  )
}
