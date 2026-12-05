import { useCallback, useMemo, type PropsWithChildren } from "react"
import { data, useRevalidator } from "react-router"

import {
  EditMemoContext, EditPlacementContext, ReadRevisionContext, SaveMemoContext, SaveProjectTitleContext,
  readImage, uploadImages, useEditWrites, type EditMemo, type EditPlacement, type SaveMemo,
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
    updatePlacement: (id, change) => commitTracked(`placement:${change.kind}:${id}`, projects.updatePlacement(projectId, id, change)),
    deletePlacement: (id) => commitTracked(`placement-delete:${id}`, projects.deletePlacement(projectId, id)),
  }), [commitTracked, projectId])
  const memo = useMemo<EditMemo>(() => ({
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
          <EditMemoContext value={memo}>
            <ReadRevisionContext value={readRevision}>{children}</ReadRevisionContext>
          </EditMemoContext>
        </EditPlacementContext>
      </SaveMemoContext>
    </SaveProjectTitleContext>
  )
}
