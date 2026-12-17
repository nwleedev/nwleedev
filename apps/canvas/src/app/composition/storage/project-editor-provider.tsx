import { useCallback, useMemo, type PropsWithChildren } from "react"
import { data, useRevalidator } from "react-router"

import {
  EditGroupContext, EditMemoContext, EditPlacementContext, ReadRevisionContext, SaveMemoContext, SaveProjectTitleContext,
  readImage, uploadImages, useEditWrites, type EditGroup, type EditMemo, type EditPlacement, type SaveMemo,
} from "@/features/edit-project/composition"

import { projects } from "./browser-projects"

type ProjectEditorProviderProps = { projectId: string }

export function ProjectEditorProvider({ children, projectId }: PropsWithChildren<ProjectEditorProviderProps>) {
  const { revalidate } = useRevalidator()
  const { commit, commitTracked, waitForWrites } = useEditWrites(revalidate)

  const saveMemo = useCallback<SaveMemo>(
    (update) => commit(projects.saveMemoUpdate(projectId, update)),
    [commit, projectId],
  )
  const saveProjectTitle = useCallback(
    (title: string) => commitTracked("project-title", projects.rename(projectId, title)),
    [commitTracked, projectId],
  )
  const placement = useMemo<EditPlacement>(() => ({
    addImages: (files) => commitTracked("image-upload", uploadImages(files, readImage, (image, memoVisible) =>
      projects.addImage(projectId, { ...image, projectId }, memoVisible),
    )),
    updateQuality: (id, quality) => commitTracked(`quality:${id}`, projects.updateQuality(projectId, id, quality)),
    updateOpacity: (id, opacity) => commitTracked(`opacity:${id}`, projects.updateOpacity(projectId, id, opacity)),
    updateLabel: (id, label) => commitTracked(`label:${id}`, projects.updateLabel(projectId, id, label)),
    updateBorder: (id, border) => commitTracked(`border:${id}`, projects.updateBorder(projectId, id, border)),
    updatePlacement: (id, change) => commitTracked(`placement:${change.kind}:${id}`, projects.updatePlacement(projectId, id, change)),
    updatePlacementsBatch: (updates) => commitTracked("placements-batch", projects.updatePlacementsBatch(projectId, updates)),
    commitScene: (changes) => commitTracked("scene-commit", projects.commitScene(projectId, changes)),
    deletePlacement: (id) => commitTracked(`placement-delete:${id}`, projects.deletePlacement(projectId, id)),
    deletePlacements: (ids) => commitTracked("placements-delete", projects.deletePlacements(projectId, ids)),
    deleteObjects: (targets) => commitTracked("objects-delete", projects.deleteObjects(projectId, targets)),
    pasteEntries: (entries) => commitTracked("paste-entries", projects.pasteEntries(projectId, entries)),
  }), [commitTracked, projectId])
  const group = useMemo<EditGroup>(() => ({
    createGroup: (placementIds, presetId) => commitTracked("group-create", projects.createGroup(projectId, placementIds, presetId)),
    ungroup: (groupId) => commitTracked(`group-ungroup:${groupId}`, projects.ungroup(projectId, groupId)),
    arrangeGroup: (groupId, direction) => commitTracked(`group-arrange:${groupId}`, projects.arrangeGroup(projectId, groupId, direction)),
    updateGroupLabel: (groupId, label) => commitTracked(`group-label:${groupId}`, projects.updateGroupLabel(projectId, groupId, label)),
    updateGroupBorder: (groupId, border) => commitTracked(`group-border:${groupId}`, projects.updateGroupBorder(projectId, groupId, border)),
    moveGroup: (groupId, dx, dy) => commitTracked(`group-move:${groupId}`, projects.moveGroup(projectId, groupId, dx, dy)),
    resizeGroup: (groupId, members) => commitTracked(`group-resize:${groupId}`, projects.resizeGroup(projectId, groupId, members)),
    deleteGroup: (groupId) => commitTracked(`group-delete:${groupId}`, projects.deleteGroup(projectId, groupId)),
  }), [commitTracked, projectId])
  const memo = useMemo<EditMemo>(() => ({
    createMemo: (position, presetId) => commitTracked("memo-create", projects.createMemo(projectId, position, presetId)),
    moveMemo: (id, x, y) => commitTracked(`memo-move:${id}`, projects.moveMemo(projectId, id, x, y)),
    deleteMemo: (id) => commitTracked(`memo-delete:${id}`, projects.deleteMemo(projectId, id)),
    deleteMemos: (ids) => commitTracked("memos-delete", projects.deleteMemos(projectId, ids)),
    updateMemoFontSize: (id, size) => commitTracked(`memo-font-size:${id}`, projects.updateMemoFontSize(projectId, id, size)),
    updateMemoBackgroundColor: (id, backgroundColor) => commitTracked(`memo-background:${id}`, projects.updateMemoBackgroundColor(projectId, id, backgroundColor)),
    updateMemoSide: (id, side) => commitTracked(`memo-side:${id}`, projects.updateMemoSide(projectId, id, side)),
    setMemoVisibility: (id, visible) => commitTracked(`visibility:${id}`, projects.setMemoVisibility(projectId, id, visible)),
    updateMemoSize: (id, size) => commitTracked(`memo-size:${id}`, projects.updateMemoSize(projectId, id, size)),
  }), [commitTracked, projectId])
  const readRevision = useCallback(async () => {
    await waitForWrites()
    const saved = await projects.read(projectId)
    if (!saved) throw data(null, { status: 404 })
    return saved.revision
  }, [projectId, waitForWrites])

  return (
    <SaveProjectTitleContext value={saveProjectTitle}>
      <SaveMemoContext value={saveMemo}>
        <EditPlacementContext value={placement}>
          <EditGroupContext value={group}>
            <EditMemoContext value={memo}>
              <ReadRevisionContext value={readRevision}>{children}</ReadRevisionContext>
            </EditMemoContext>
          </EditGroupContext>
        </EditPlacementContext>
      </SaveMemoContext>
    </SaveProjectTitleContext>
  )
}
