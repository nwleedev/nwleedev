import { createContext, useContext } from "react"

import type {
  BorderStyle, ChangedSize, DeleteObjectsInput, GroupLayoutDirection, ImageGroup, Memo, MemoSide, MemoUpdate,
  Placement, PlacementGeometry, SceneCommitInput,
} from "@/entities/project"

import type { uploadImages } from "./model/upload-images"

export type SaveMemo = (update: MemoUpdate) => Promise<void>
export type SaveProjectTitle = (title: string) => Promise<void>

export type PasteEntries = {
  placements: readonly Placement[]
  groups: readonly ImageGroup[]
  memos: readonly Memo[]
  memoUpdates?: readonly MemoUpdate[]
}

export type PastedIds = {
  placementIds: string[]
  groupIds: string[]
  memoIds: string[]
  revision?: number
}

export type EditPlacement = {
  addImages: (files: readonly File[]) => ReturnType<typeof uploadImages>
  updateQuality: (id: string, quality: number) => Promise<number | undefined | void>
  updateOpacity: (id: string, opacity: number) => Promise<number | undefined | void>
  updateLabel: (id: string, label: string) => Promise<number | undefined | void>
  updateBorder: (id: string, border: BorderStyle) => Promise<number | undefined | void>
  updatePlacement: (id: string, change: PlacementGeometry) => Promise<number | undefined>
  updatePlacementsBatch: (updates: readonly { id: string; change: PlacementGeometry }[]) => Promise<number | undefined>
  commitScene?: (changes: SceneCommitInput) => Promise<number | undefined>
  deletePlacement: (id: string) => Promise<boolean>
  deletePlacements: (ids: readonly string[]) => Promise<boolean>
  deleteObjects?: (targets: DeleteObjectsInput) => Promise<number | undefined>
  pasteEntries: (entries: PasteEntries) => Promise<PastedIds>
}

export type EditGroup = {
  createGroup: (placementIds: readonly string[], presetId?: string) => Promise<string | undefined>
  ungroup: (groupId: string) => Promise<boolean>
  arrangeGroup: (groupId: string, direction: GroupLayoutDirection) => Promise<number | undefined>
  updateGroupLabel: (groupId: string, label: string) => Promise<number | undefined | void>
  updateGroupBorder: (groupId: string, border: BorderStyle) => Promise<number | undefined | void>
  moveGroup: (groupId: string, dx: number, dy: number) => Promise<number | undefined>
  resizeGroup: (
    groupId: string,
    members: readonly { id: string; x: number; y: number; width: number; height: number }[],
  ) => Promise<number | undefined>
  deleteGroup: (groupId: string) => Promise<boolean>
}

export type EditMemo = {
  createMemo: (position: { x: number; y: number }, presetId?: string) => Promise<string>
  moveMemo: (memoId: string, x: number, y: number) => Promise<number | undefined>
  deleteMemo: (memoId: string) => Promise<boolean>
  deleteMemos: (memoIds: readonly string[]) => Promise<boolean>
  updateMemoFontSize: (memoId: string, fontSize: number) => Promise<number | undefined | void>
  updateMemoBackgroundColor: (memoId: string, backgroundColor: string) => Promise<number | undefined | void>
  updateMemoSide: (memoId: string, side: MemoSide) => Promise<number | undefined | void>
  setMemoVisibility: (placementId: string, visible: boolean) => Promise<number | undefined | void>
  updateMemoSize: (memoId: string, size: ChangedSize & { dx?: number; dy?: number }) => Promise<number | undefined>
}

export type ReadRevision = () => Promise<number>

export const SaveMemoContext = createContext<SaveMemo | null>(null)
export const SaveProjectTitleContext = createContext<SaveProjectTitle | null>(null)
export const EditPlacementContext = createContext<EditPlacement | null>(null)
export const EditGroupContext = createContext<EditGroup | null>(null)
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

export function useEditGroup() {
  const edit = useContext(EditGroupContext)
  if (!edit) throw new Error("Group editing requires group operations")
  return edit
}

export function useEditMemo() {
  const edit = useContext(EditMemoContext)
  if (!edit) throw new Error("Memo editing requires memo operations")
  return edit
}

export function useReadRevision() {
  const read = useContext(ReadRevisionContext)
  if (!read) throw new Error("Editor requires a saved revision reader")
  return read
}
