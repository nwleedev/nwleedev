import { useCallback, useMemo, useState, type PropsWithChildren } from "react"
import { data, useRevalidator } from "react-router"

import {
  EditMemoContext, EditPlacementContext, ReadRevisionContext, SaveMemoContext,
  type EditMemo, type EditPlacement, type SaveMemo,
} from "@/features/edit-project/composition"

import { projects } from "./browser-projects"

export function ProjectEditorProvider({ children, projectId }: PropsWithChildren<{ projectId: string }>) {
  const { revalidate } = useRevalidator()
  const [imageWrites] = useState(() => new Map<string, Promise<void>>())
  const commit = useCallback(async (operation: Promise<unknown>) => {
    await operation
    await revalidate()
  }, [revalidate])
  const commitImage = useCallback((key: string, operation: Promise<unknown>) => {
    const write = commit(operation)
    imageWrites.set(key, write)
    return write.then(() => {
      if (imageWrites.get(key) === write) imageWrites.delete(key)
    })
  }, [commit, imageWrites])

  const saveMemo = useCallback<SaveMemo>(
    (update) => commit(projects.saveMemoUpdate(projectId, update)),
    [commit, projectId],
  )
  const placement = useMemo<EditPlacement>(() => ({
    addImage: (image) => commit(projects.addImage(projectId, { ...image, projectId })),
    renameImage: (id, name) => commitImage(`name:${id}`, projects.renameImage(projectId, id, name)),
    updateQuality: (id, quality) => commitImage(`quality:${id}`, projects.updateQuality(projectId, id, quality)),
    updatePlacement: (id, change) => commit(projects.updatePlacement(projectId, id, change)),
  }), [commit, commitImage, projectId])
  const memo = useMemo<EditMemo>(() => ({
    addMemo: (id) => commit(projects.addMemo(projectId, id)),
    updateMemoSide: (id, side) => commit(projects.updateMemoSide(projectId, id, side)),
    updateMemoSize: (id, size) => commit(projects.updateMemoSize(projectId, id, size)),
  }), [commit, projectId])
  const readRevision = useCallback(async () => {
    await Promise.all(imageWrites.values())
    const saved = await projects.read(projectId)
    if (!saved) throw data(null, { status: 404 })
    return saved.revision
  }, [projectId, imageWrites])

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
