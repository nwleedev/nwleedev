import { Trash2, X } from "lucide-react"
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react"
import { SheetContent } from "react-aria-components/Sheet"

import type { ProjectDocument } from "@/entities/project"
import {
  ColorDisclosureSheetProvider,
  GroupDetail,
  ImageDetail,
  MemoDetail,
  useEditGroup,
  useEditMemo,
  useEditPlacement,
} from "@/features/edit-project"
import { revealActiveControl } from "@/shared/input"
import { IconButton, ImageThumbnail, MobileSheet, useMobileSheetDismiss } from "@/shared/ui"

import { useObjectActions, useSelectedObject } from "../model/object-editing"
import { ImageQuality } from "./image-quality"

export type InspectorProps = {
  document: ProjectDocument
  mobile: boolean
  open: boolean
  close: () => void
  panelRef: RefObject<HTMLElement | null>
  onMobilePresenceChange: (present: boolean) => void
  onExitComplete: () => void
}

type InspectorHeadingProps = {
  close: () => void
  mobile: boolean
  thumbnail?: Blob
  title?: string
  deleteLabel?: string
  deleteDisabled?: boolean
  onDelete?: () => void
}

function revealFocusedControl(body: HTMLDivElement) {
  if (!body.contains(body.ownerDocument.activeElement)) return
  const scrollsOutsideBody = getComputedStyle(body).overflowY === "visible"
  const scroller = scrollsOutsideBody ? (body.parentElement ?? body) : body
  return revealActiveControl(scroller, scroller)
}

function InspectorHeading({
  close,
  mobile,
  thumbnail,
  title,
  deleteLabel,
  deleteDisabled,
  onDelete,
}: InspectorHeadingProps) {
  const dismiss = useMobileSheetDismiss() ?? close
  const desktopDelete = mobile ? undefined : onDelete

  return (
    <header className="editor-inspector-heading">
      {thumbnail && (
        <div className="editor-inspector-thumb">
          <ImageThumbnail original={thumbnail} alt="선택한 이미지" />
        </div>
      )}
      {(!thumbnail && title) && (
        <h2 className="editor-inspector-title">{title}</h2>
      )}
      <div className="editor-inspector-actions">
        {desktopDelete && (
          <IconButton
            className="editor-inspector-action is-danger"
            aria-label={deleteLabel ?? "객체 삭제"}
            isDisabled={deleteDisabled}
            onPress={desktopDelete}
          >
            <Trash2 aria-hidden="true" />
          </IconButton>
        )}
        <IconButton
          autoFocus={mobile}
          className="editor-inspector-close"
          aria-label="상세 닫기"
          onPress={dismiss}
        >
          <X aria-hidden="true" />
        </IconButton>
      </div>
    </header>
  )
}

export function Inspector({
  document,
  mobile,
  open,
  close,
  panelRef,
  onMobilePresenceChange,
  onExitComplete,
}: InspectorProps) {
  const [colorSheet, setColorSheet] = useState<HTMLDivElement | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const {
    placement,
    original,
    resizeMode,
    selectResizeMode,
    placementDeletionPending,
    selectedGroup,
    selectedMemo,
  } = useSelectedObject()
  const {
    editPlacement,
    deleteSelectedPlacement,
    deleteSelection,
    ungroupSelection,
  } = useObjectActions()
  const editPlacementOps = useEditPlacement()
  const editGroupOps = useEditGroup()
  const editMemoOps = useEditMemo()

  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!open || !body) return
    return revealFocusedControl(body)?.unsubscribe
  }, [mobile, open])

  const bindPanel = useCallback((element: HTMLElement | null) => {
    panelRef.current = element
    if (mobile) onMobilePresenceChange(element !== null)
  }, [mobile, onMobilePresenceChange, panelRef])

  const groups = document.groups ?? []
  const groupIndex = selectedGroup ? groups.findIndex(({ id }) => id === selectedGroup.id) : -1
  const groupOrder = groupIndex >= 0 ? groupIndex + 1 : 1
  const groupMemberCount = selectedGroup
    ? document.placements.filter((item) => item.groupId === selectedGroup.id).length
    : 0

  const selectedOriginal = placement ? original : undefined
  const trimmedGroupLabel = selectedGroup?.label?.trim()
  const groupHeadingLabel = trimmedGroupLabel ? trimmedGroupLabel : `그룹 ${groupOrder}`
  const mobileGroupTitle = selectedGroup ? `${groupHeadingLabel} (${groupMemberCount})` : undefined
  const mobileMemoTitle = selectedMemo ? "메모 상세" : undefined
  const headingTitle = mobile ? (mobileGroupTitle ?? mobileMemoTitle) : undefined
  const deleteLabel = selectedOriginal
    ? "객체 삭제"
    : (selectedGroup ? "그룹 삭제" : (selectedMemo ? "메모 삭제" : undefined))
  const handleDelete = selectedOriginal
    ? () => { void deleteSelectedPlacement() }
    : ((selectedGroup || selectedMemo) ? () => { void deleteSelection() } : undefined)

  const panelLabel = selectedGroup ? "그룹 상세" : (selectedMemo ? "메모 상세" : "이미지 상세")

  const content = (
    <div className="editor-inspector-stack">
      <ColorDisclosureSheetProvider anchor={panelRef} sheet={mobile ? colorSheet : null}>
        <InspectorHeading
          close={close}
          mobile={mobile}
          thumbnail={selectedOriginal?.original}
          title={headingTitle}
          deleteLabel={deleteLabel}
          deleteDisabled={Boolean(selectedOriginal) && placementDeletionPending}
          onDelete={handleDelete}
        />
        <div ref={bodyRef} className="editor-inspector-body" role="region" aria-label={panelLabel}>
          {placement && original && (
            <ImageDetail
              key={placement.id}
              original={original}
              placement={placement}
              mode={resizeMode}
              mobile={mobile}
              deletionPending={placementDeletionPending}
              onSaveGeometry={editPlacement}
              onModeChange={selectResizeMode}
              onSaveLabel={(label) => editPlacementOps.updateLabel(placement.id, label)}
              onSaveBorder={(border) => editPlacementOps.updateBorder(placement.id, border)}
              onDelete={deleteSelectedPlacement}
              qualitySlot={<ImageQuality placement={placement} original={original.original} />}
            />
          )}
          {selectedGroup && (
            <GroupDetail
              key={selectedGroup.id}
              group={selectedGroup}
              groupOrder={groupOrder}
              memberCount={groupMemberCount}
              mobile={mobile}
              onSaveLabel={(label) => editGroupOps.updateGroupLabel(selectedGroup.id, label)}
              onSaveBorder={(border) => editGroupOps.updateGroupBorder(selectedGroup.id, border)}
              onArrange={async (direction) => {
                await editGroupOps.arrangeGroup(selectedGroup.id, direction)
              }}
              onUngroup={ungroupSelection}
              onDelete={deleteSelection}
            />
          )}
          {selectedMemo && (
            <MemoDetail
              key={selectedMemo.id}
              memo={selectedMemo}
              savedUpdates={document.memoUpdates}
              mobile={mobile}
              onSaveFontSize={(fontSize) => editMemoOps.updateMemoFontSize(selectedMemo.id, fontSize)}
              onSaveBackgroundColor={(hex) => editMemoOps.updateMemoBackgroundColor(selectedMemo.id, hex)}
              onDelete={deleteSelection}
            />
          )}
        </div>
      </ColorDisclosureSheetProvider>
      <div ref={setColorSheet} className="editor-inspector-subview" />
    </div>
  )

  if (mobile) {
    return (
      <MobileSheet
        className="editor-inspector-sheet"
        isOpen={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) close()
        }}
        onExitComplete={onExitComplete}
      >
        <SheetContent
          ref={bindPanel}
          id="editor-inspector"
          className="editor-inspector dark-detail-surface"
          aria-label={panelLabel}
          data-mobile="true"
          data-surface="dark"
        >
          <div className="editor-inspector-viewport">{content}</div>
        </SheetContent>
      </MobileSheet>
    )
  }

  return (
    <aside
      ref={bindPanel}
      id="editor-inspector"
      className="editor-inspector dark-detail-surface"
      aria-label={panelLabel}
      data-open={open}
      data-mobile="false"
    >
      {content}
    </aside>
  )
}
