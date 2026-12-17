import type { ReactNode } from "react"
import { SaveMemoContext, type SaveMemo } from "../operations"

export interface SaveMemoProviderProps {
  save: SaveMemo
  children: ReactNode
}

export function SaveMemoProvider({ save, children }: SaveMemoProviderProps) {
  return <SaveMemoContext value={save}>{children}</SaveMemoContext>
}
