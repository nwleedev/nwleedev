import { createContext, useContext } from "react"

import type { usePlacementEditing } from "@/features/edit-project"

type ObjectEditing = Pick<ReturnType<typeof usePlacementEditing>,
  "placement" | "original" | "memo" | "resizeMode" | "editPlacement" | "resizeMemo" | "selectResizeMode"
> & {
  openInspector: () => void
}

export const ObjectEditingContext = createContext<ObjectEditing | undefined>(undefined)

export function useObjectEditing() {
  const editing = useContext(ObjectEditingContext)
  if (!editing) throw new Error("Object editing requires an editor")
  return editing
}
