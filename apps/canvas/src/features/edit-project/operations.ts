import { createContext, useContext } from "react"

import type { ChangedSize, Memo, MemoUpdate, PlacementGeometry } from "@/entities/project"

import type { uploadImages } from "./model/upload-images"

export type SaveMemo = (update: MemoUpdate) => Promise<void>
type SaveProjectTitle = (title: string) => Promise<void>
export type EditPlacement = {
  addImages: (files: readonly File[]) => ReturnType<typeof uploadImages>
  renameImage: (id: string, name: string) => Promise<void>
  updateQuality: (id: string, quality: number) => Promise<void>
  updateOpacity: (id: string, opacity: number) => Promise<void>
  updatePlacement: (id: string, change: PlacementGeometry) => Promise<number | undefined>
}
export type EditMemo = {
  updateMemoFontSize: (memoId: string, fontSize: number) => Promise<void>
  updateMemoBackgroundColor: (memoId: string, backgroundColor: string) => Promise<void>
  updateMemoSide: (memoId: string, side: Memo["side"]) => Promise<void>
  setMemoVisibility: (placementId: string, visible: boolean) => Promise<void>
  updateMemoSize: (memoId: string, size: ChangedSize) => Promise<number | undefined>
}
export type ReadRevision = () => Promise<number>

export const SaveMemoContext = createContext<SaveMemo | null>(null)
export const SaveProjectTitleContext = createContext<SaveProjectTitle | null>(null)
export const EditPlacementContext = createContext<EditPlacement | null>(null)
export const EditMemoContext = createContext<EditMemo | null>(null)
export const ReadRevisionContext = createContext<ReadRevision | null>(null)

export function useSaveMemo() {
  const save = useContext(SaveMemoContext)
  if (!save) throw new Error("Memo editing requires a save operation")
  return save
}

export function useSaveProjectTitle() {
  const save = useContext(SaveProjectTitleContext)
  if (!save) throw new Error("Project title editing requires a save operation")
  return save
}

export function useEditPlacement() {
  const edit = useContext(EditPlacementContext)
  if (!edit) throw new Error("Image editing requires placement operations")
  return edit
}

export function useEditMemo() {
  const edit = useContext(EditMemoContext)
  if (!edit) throw new Error("Memo editing requires attachment operations")
  return edit
}

export function useReadRevision() {
  const read = useContext(ReadRevisionContext)
  if (!read) throw new Error("Editor requires a saved revision reader")
  return read
}
