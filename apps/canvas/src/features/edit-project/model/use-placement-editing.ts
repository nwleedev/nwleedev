import { useCallback, useState } from "react"

import type { ChangedSize, PlacementGeometry, PlacementResizeMode, ProjectDocument } from "@/entities/project"

import { useEditMemo, useEditPlacement } from "../operations"

export function usePlacementEditing(document: ProjectDocument) {
  const { updatePlacement } = useEditPlacement()
  const { updateMemoSize } = useEditMemo()
  const [selected, select] = useState<string>()
  const [cropTarget, setCropTarget] = useState<string>()
  const [resizeModeWrite, setResizeModeWrite] = useState<{
    placementId: string
    mode: Exclude<PlacementResizeMode, "crop">
    revision?: number
  }>()
  const [placementFailed, setPlacementFailed] = useState(false)
  const [memoResizeFailed, setMemoResizeFailed] = useState(false)
  const placement = document.placements.find(({ id }) => id === selected)
  const selectedId = placement?.id
  const cropActive = !!placement && cropTarget === selectedId
  const savedResizeMode = placement?.keepRatio === false ? "free" : "ratio"
  const pendingMode = resizeModeWrite && resizeModeWrite.placementId === selectedId &&
    (resizeModeWrite.revision === undefined || document.project.revision < resizeModeWrite.revision)
    ? resizeModeWrite.mode
    : undefined
  const resizeMode: PlacementResizeMode = cropActive ? "crop" : pendingMode ?? savedResizeMode
  const memo = document.memos.find(({ placementId }) => placementId === selectedId)
  const original = document.assets.find(({ id }) => id === placement?.assetId)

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

  return { placement, selectedId, original, memo, resizeMode, selectPlacement, editPlacement, resizeMemo, selectResizeMode, placementFailed, memoResizeFailed }
}
