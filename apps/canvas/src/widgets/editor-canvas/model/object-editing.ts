import { createContext, useContext } from "react"

import type { ImageGroup, Memo } from "@/entities/project"
import type { usePlacementEditing } from "@/features/edit-project"

import type { SelectionState } from "./selection"

type PlacementEditing = ReturnType<typeof usePlacementEditing>

export type ObjectActions = Pick<PlacementEditing, "deleteSelectedPlacement" | "editPlacement" | "resizeMemo"> & {
  openInspector: () => void
  copySelection: () => void
  pasteClipboard: () => Promise<void>
  deleteSelection: () => Promise<boolean>
  createGroup: () => Promise<void>
  ungroupSelection: () => Promise<void>
  createMemo: () => Promise<void>
}

export type SelectedObject = Pick<PlacementEditing,
  "placement" | "original" | "memo" | "resizeMode" | "selectResizeMode" |
  "placementDeletionPending"
> & {
  selection: SelectionState
  selectedGroup?: ImageGroup
  selectedMemo?: Memo
  hasClipboard: boolean
}

export const ObjectActionsContext = createContext<ObjectActions | undefined>(undefined)
export const SelectedObjectContext = createContext<SelectedObject | undefined>(undefined)

export function useObjectActions() {
  const actions = useContext(ObjectActionsContext)
  if (!actions) throw new Error("Object actions require an editor")
  return actions
}

export function useSelectedObject() {
  const object = useContext(SelectedObjectContext)
  if (!object) throw new Error("Object selection requires an editor")
  return object
}
