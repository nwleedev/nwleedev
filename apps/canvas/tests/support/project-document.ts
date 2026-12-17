import {
  createDetachedMemo,
  defaultBorderStyle,
  defaultOpacity,
  maximumQuality,
} from "@/entities/project"
import type {
  Asset,
  ImageGroup,
  Memo,
  Placement,
  Project,
  ProjectDocument,
} from "@/entities/project"

const defaultProjectId = "project-1"
const defaultProjectTitle = "Project 1"
const defaultAssetId = "asset-1"
const defaultPlacementId = "placement-1"
const defaultGroupId = "group-1"
const defaultMemoId = "memo-1"
const defaultWidth = 200
const defaultHeight = 100
const defaultUpdatedAt = 1
const defaultRevision = 1

export function buildAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: defaultAssetId,
    projectId: defaultProjectId,
    mimeType: "image/png",
    originalWidth: defaultWidth,
    originalHeight: defaultHeight,
    original: new Blob(),
    ...overrides,
  }
}

export function buildPlacement(overrides: Partial<Placement> = {}): Placement {
  return {
    id: defaultPlacementId,
    projectId: defaultProjectId,
    assetId: defaultAssetId,
    registrationOrder: 1,
    border: { ...defaultBorderStyle },
    x: 0,
    y: 0,
    width: defaultWidth,
    height: defaultHeight,
    zIndex: 0,
    quality: maximumQuality,
    opacity: defaultOpacity,
    ...overrides,
  }
}

export function buildGroup(overrides: Partial<ImageGroup> = {}): ImageGroup {
  return {
    id: defaultGroupId,
    projectId: defaultProjectId,
    order: 1,
    border: { ...defaultBorderStyle },
    zIndex: 0,
    ...overrides,
  }
}

export function buildDetachedMemo(overrides: Partial<Memo> = {}): Memo {
  return {
    ...createDetachedMemo(defaultMemoId, defaultProjectId, { x: 0, y: 0 }, 0),
    ...overrides,
  }
}

export function buildProjectDocument(overrides: Partial<ProjectDocument> = {}): ProjectDocument {
  const project: Project = {
    id: defaultProjectId,
    title: defaultProjectTitle,
    updatedAt: defaultUpdatedAt,
    revision: defaultRevision,
  }
  return {
    project,
    assets: [],
    placements: [],
    groups: [],
    memos: [],
    memoUpdates: [],
    ...overrides,
  }
}
