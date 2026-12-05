import { createContext, useContext } from "react"

import type { usePlacementEditing } from "@/features/edit-project"

type PlacementEditing = ReturnType<typeof usePlacementEditing>

type ObjectActions = Pick<PlacementEditing, "deleteSelectedPlacement" | "editPlacement" | "resizeMemo"> & {
  openInspector: () => void
}

type SelectedObject = Pick<PlacementEditing,
  "placement" | "original" | "memo" | "resizeMode" | "selectResizeMode" |
  "placementDeletionPending"
>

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
