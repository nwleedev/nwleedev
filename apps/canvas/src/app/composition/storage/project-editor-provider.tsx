import { useCallback, useMemo, type PropsWithChildren } from "react"
import { data, useRevalidator } from "react-router"

import {
  EditMemoContext, EditPlacementContext, ReadRevisionContext, SaveMemoContext,
  type EditMemo, type EditPlacement, type SaveMemo,
} from "@/features/edit-project/composition"

import { projects } from "./browser-projects"

export function ProjectEditorProvider({ children, projectId }: PropsWithChildren<{ projectId: string }>) {
  const { revalidate } = useRevalidator()
  const commit = useCallback(async (operation: Promise<unknown>) => {
    await operation
    await revalidate()
  }, [revalidate])

  const saveMemo = useCallback<SaveMemo>(
    (update) => commit(projects.saveMemoUpdate(projectId, update)),
    [commit, projectId],
  )
  const placement = useMemo<EditPlacement>(() => ({
    addImage: (image) => commit(projects.addImage(projectId, { ...image, projectId })),
    updateQuality: (id, quality) => commit(projects.updateQuality(projectId, id, quality)),
    updatePlacement: (id, change) => commit(projects.updatePlacement(projectId, id, change)),
  }), [commit, projectId])
  const memo = useMemo<EditMemo>(() => ({
    addMemo: (id) => commit(projects.addMemo(projectId, id)),
    updateMemoSide: (id, side) => commit(projects.updateMemoSide(projectId, id, side)),
    updateMemoSize: (id, size) => commit(projects.updateMemoSize(projectId, id, size)),
  }), [commit, projectId])
  const readRevision = useCallback(async () => {
    const saved = await projects.read(projectId)
    if (!saved) throw data(null, { status: 404 })
    return saved.revision
  }, [projectId])

  return (
    <SaveMemoContext value={saveMemo}>
      <EditPlacementContext value={placement}>
        <EditMemoContext value={memo}>
          <ReadRevisionContext value={readRevision}>{children}</ReadRevisionContext>
        </EditMemoContext>
      </EditPlacementContext>
    </SaveMemoContext>
  )
}
