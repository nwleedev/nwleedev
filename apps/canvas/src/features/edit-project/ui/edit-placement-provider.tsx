import type { ReactNode } from "react"
import { EditPlacementContext, type EditPlacement } from "../operations"

export interface EditPlacementProviderProps {
  value: EditPlacement
  children: ReactNode
}

export function EditPlacementProvider({ value, children }: EditPlacementProviderProps) {
  return <EditPlacementContext value={value}>{children}</EditPlacementContext>
}
