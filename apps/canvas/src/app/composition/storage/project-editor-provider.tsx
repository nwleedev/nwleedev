import { useCallback, useMemo, useState, type PropsWithChildren } from "react"
import { data, useRevalidator } from "react-router"

import {
  EditMemoContext, EditPlacementContext, ReadRevisionContext, SaveMemoContext,
  type EditMemo, type EditPlacement, type SaveMemo,
} from "@/features/edit-project/composition"

import { projects } from "./browser-projects"

export function ProjectEditorProvider({ children, projectId }: PropsWithChildren<{ projectId: string }>) {
  const { revalidate } = useRevalidator()
  const [trackedWrites] = useState(() => new Map<string, Promise<void>>())
  const commit = useCallback(async (operation: Promise<unknown>) => {
    await operation
    await revalidate()
  }, [revalidate])
  const commitTracked = useCallback((key: string, operation: Promise<unknown>) => {
    const write = commit(operation)
    trackedWrites.set(key, write)
    return write.then(() => {
      if (trackedWrites.get(key) === write) trackedWrites.delete(key)
    })
  }, [commit, trackedWrites])

  const saveMemo = useCallback<SaveMemo>(
    (update) => commit(projects.saveMemoUpdate(projectId, update)),
    [commit, projectId],
  )
  const placement = useMemo<EditPlacement>(() => ({
    addImage: (image) => commit(projects.addImage(projectId, { ...image, projectId })),
    renameImage: (id, name) => commitTracked(`name:${id}`, projects.renameImage(projectId, id, name)),
    updateQuality: (id, quality) => commitTracked(`quality:${id}`, projects.updateQuality(projectId, id, quality)),
    updatePlacement: (id, change) => commitTracked(`placement:${change.kind}:${id}`, projects.updatePlacement(projectId, id, change)),
  }), [commit, commitTracked, projectId])
  const memo = useMemo<EditMemo>(() => ({
    addMemo: (id) => commit(projects.addMemo(projectId, id)),
    updateMemoSide: (id, side) => commitTracked(`memo-side:${id}`, projects.updateMemoSide(projectId, id, side)),
    updateMemoVisibility: (id, hidden) => commitTracked(`visibility:${id}`, projects.updateMemoVisibility(projectId, id, hidden)),
    updateMemoSize: (id, size) => commitTracked(`memo-size:${id}`, projects.updateMemoSize(projectId, id, size)),
  }), [commit, commitTracked, projectId])
  const readRevision = useCallback(async () => {
    await Promise.all(trackedWrites.values())
    const saved = await projects.read(projectId)
    if (!saved) throw data(null, { status: 404 })
    return saved.revision
  }, [projectId, trackedWrites])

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
