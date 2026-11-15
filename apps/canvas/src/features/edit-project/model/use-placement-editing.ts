import { useState } from "react"

import type { PlacementGeometry, ProjectDocument, Size } from "@/entities/project"

import { useEditMemo, useEditPlacement } from "../operations"

export function usePlacementEditing(document: ProjectDocument) {
  const { updatePlacement } = useEditPlacement()
  const { updateMemoSize } = useEditMemo()
  const [selected, select] = useState<string>()
  const [cropTarget, setCropTarget] = useState<string>()
  const [placementFailed, setPlacementFailed] = useState(false)
  const [memoResizeFailed, setMemoResizeFailed] = useState(false)
  const placement = document.placements.find(({ id }) => id === selected)
  const selectedId = placement?.id
  const cropActive = !!placement && placement.keepRatio === false && cropTarget === selectedId
  const memo = document.memos.find(({ placementId }) => placementId === selectedId)
  const original = document.assets.find(({ id }) => id === placement?.assetId)

  function selectPlacement(next: string | undefined) {
    if (next !== selected) setCropTarget(undefined)
    select(next)
  }

  async function editPlacement(id: string, change: PlacementGeometry) {
    try {
      const revision = await updatePlacement(id, change)
      if (change.kind === "ratio" && change.keepRatio) setCropTarget(undefined)
      setPlacementFailed(false)
      return revision ?? false
    } catch {
      setPlacementFailed(true)
      return false
    }
  }

  async function resizeMemo(id: string, size: Size) {
    try {
      const revision = await updateMemoSize(id, size)
      setMemoResizeFailed(false)
      return revision ?? false
    } catch {
      setMemoResizeFailed(true)
      return false
    }
  }

  function toggleCrop(enabled: boolean) {
    setCropTarget(enabled ? selectedId : undefined)
  }

  return { placement, selectedId, original, memo, cropActive, selectPlacement, editPlacement, resizeMemo, toggleCrop, placementFailed, memoResizeFailed }
}
