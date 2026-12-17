import type { ReactNode } from "react"
import { SaveProjectTitleContext, type SaveProjectTitle } from "../operations"

export interface ProjectTitleProviderProps {
  save: SaveProjectTitle
  children: ReactNode
}

export function ProjectTitleProvider({ save, children }: ProjectTitleProviderProps) {
  return <SaveProjectTitleContext value={save}>{children}</SaveProjectTitleContext>
}
