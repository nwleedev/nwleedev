import type { DBSchema } from "idb"

import type { Asset, ImageGroup, Memo, MemoUpdate, Placement, Project } from "@/entities/project"

export interface Schema extends DBSchema {
  projects: { key: string; value: Project; indexes: { updatedAt: number } }
  assets: { key: [string, string]; value: Asset }
  placements: {
    key: string
    value: Placement
    indexes: { projectOrder: [string, number]; asset: [string, string] }
  }
  groups: {
    key: string
    value: ImageGroup
    indexes: { projectOrder: [string, number] }
  }
  memos: {
    key: string
    value: Memo
    indexes: { projectOrder: [string, number] }
  }
  memoUpdates: { key: [string, string]; value: MemoUpdate }
}
