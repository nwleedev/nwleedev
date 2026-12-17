import { useCallback, useRef, useState } from "react"

import type { ChangedSize, PlacementGeometry, PlacementResizeMode, ProjectDocument } from "@/entities/project"

import { useEditMemo, useEditPlacement } from "../operations"

type PlacementDeletion = { placementId: string; status: "pending" | "failed" | "completed" }

export function usePlacementEditing(document: ProjectDocument) {
  const { deletePlacement: deletePlacementInProject, updatePlacement } = useEditPlacement()
  const { updateMemoSize } = useEditMemo()
  const [selected, select] = useState<string>()
  const [cropTarget, setCropTarget] = useState<string>()
  const [resizeModeWrite, setResizeModeWrite] = useState<{
    placementId: string
    mode: Exclude<PlacementResizeMode, "crop">
    revision?: number
  }>()
  const [placementDeletion, setPlacementDeletion] = useState<PlacementDeletion>()
  const deletionInProgress = useRef<string | undefined>(undefined)
  const [placementFailed, setPlacementFailed] = useState(false)
  const [memoResizeFailed, setMemoResizeFailed] = useState(false)
  const placement = document.placements.find(({ id }) => id === selected)
  const selectedId = placement?.id
  const cropActive = Boolean(placement) && (cropTarget === selectedId)
  const savedResizeMode = placement?.keepRatio === false ? "free" : "ratio"
  const matchesSelectedWrite = (resizeModeWrite !== undefined) && (resizeModeWrite.placementId === selectedId)
  const pendingWriteRevision = resizeModeWrite?.revision
  const writeStillPending = (pendingWriteRevision === undefined) || (document.project.revision < pendingWriteRevision)
  const pendingMode = (matchesSelectedWrite && writeStillPending) ? resizeModeWrite.mode : undefined
  const resizeMode: PlacementResizeMode = cropActive ? "crop" : (pendingMode ?? savedResizeMode)
  const memo = document.memos.find(({ placementId }) => placementId === selectedId)
  const original = document.assets.find(({ id }) => id === placement?.assetId)
  const placementDeletionPending = placementDeletion?.status === "pending"
  const placementDeletionFailed = (placementDeletion?.status === "failed") && (placementDeletion.placementId === selectedId)
  const placementDeletionCompleted = placementDeletion?.status === "completed" ? placementDeletion.placementId : undefined

  function selectPlacement(next: string | undefined) {
    if (next !== selected) {
      setCropTarget(undefined)
      setResizeModeWrite(undefined)
    }
    select(next)
  }

  const editPlacement = useCallback(async (id: string, change: PlacementGeometry) => {
    try {
      const revision = await updatePlacement(id, change)
      setPlacementFailed(false)
      return revision ?? false
    } catch {
      setPlacementFailed(true)
      return false
    }
  }, [updatePlacement])

  const resizeMemo = useCallback(async (id: string, size: ChangedSize) => {
    try {
      const revision = await updateMemoSize(id, size)
      setMemoResizeFailed(false)
      return revision ?? false
    } catch {
      setMemoResizeFailed(true)
      return false
    }
  }, [updateMemoSize])

  const deleteSelectedPlacement = useCallback(async () => {
    const placementId = selectedId
    if ((!placementId) || (deletionInProgress.current !== undefined)) return false

    deletionInProgress.current = placementId
    setPlacementDeletion({ placementId, status: "pending" })
    try {
      const deleted = await deletePlacementInProject(placementId)
      if (!deleted) {
        setPlacementDeletion((current) => current?.placementId === placementId ? undefined : current)
        return false
      }

      select((current) => current === placementId ? undefined : current)
      setCropTarget((current) => current === placementId ? undefined : current)
      setResizeModeWrite((current) => current?.placementId === placementId ? undefined : current)
      setPlacementDeletion({ placementId, status: "completed" })
      return true
    } catch {
      setPlacementDeletion({ placementId, status: "failed" })
      return false
    } finally {
      deletionInProgress.current = undefined
    }
  }, [deletePlacementInProject, selectedId])

  const selectResizeMode = useCallback(async (mode: PlacementResizeMode) => {
    if (!selectedId) return
    if (mode === "crop") {
      setResizeModeWrite(undefined)
      setCropTarget(selectedId)
      return
    }

    setCropTarget(undefined)
    const write = { placementId: selectedId, mode }
    setResizeModeWrite(write)
    const revision = await editPlacement(selectedId, { kind: "ratio", keepRatio: mode === "ratio" })
    setResizeModeWrite((current) => current === write
      ? revision === false ? undefined : { ...write, revision }
      : current)
  }, [editPlacement, selectedId])

  return {
    placement, selectedId, original, memo, resizeMode, selectPlacement, editPlacement, resizeMemo, selectResizeMode,
    deleteSelectedPlacement, placementDeletionPending, placementDeletionFailed, placementDeletionCompleted,
    placementFailed, memoResizeFailed,
  }
}
