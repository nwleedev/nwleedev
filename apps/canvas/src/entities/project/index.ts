export {
  attachMemo, createDetachedMemo, defaultBorderColor, defaultBorderStyle, defaultMemoBackgroundColor,
  defaultMemoFontSize, defaultOpacity, maximumBorderWidth, maximumImageOpacity, maximumMemoFontSize,
  minimumBorderWidth, minimumImageOpacity, minimumMemoFontSize, placeOriginal, validateMemoFontSize,
} from "./model/records"
export type { Asset, BorderStyle, GroupLayoutDirection, ImageGroup, Memo, MemoSide, MemoUpdate, Placement, SourceRect } from "./model/records"
export {
  applyPlacementGeometry, attachedMemoRect, memoTextRect, moveMemo, resizeMemo, resizePlacementAtWidth,
  resizePlacementDimension, samePlacementGeometry, validatePlacementGeometry, validateSize,
} from "./model/geometry"
export type {
  ChangedSize, PlacementDimensionChange, PlacementGeometry, PlacementResizeMode, Rect, Size, StoredPlacementGeometry,
} from "./model/geometry"
export { edgePoint, memoSizeAtEdge, resizeImageCorner, resizeImageEdge } from "./model/resize-edge"
export {
  badgeCharacterWidth, badgeFontSize, badgeGap, badgeHeight, badgeMaxWidth, badgeMinimumWidth, badgePaddingX,
  borderInsetRect, borderOuterBounds, borderOutsetRect, effectiveWorldStroke, estimateBadgeWidth, groupOuterBadgeRect,
  groupOuterBounds, outsideBadgeRect, resolveBorderStyle, truncateBadgeLabel,
} from "./model/border-geometry"
export {
  nextGroupOrder, nextRegistrationOrder, normalizeLabel, renumberPlacements,
  resolveGroupBadgeLabel, resolvePlacementBadgeLabel,
} from "./model/registration-order"
export { buildSceneOrder, nextSceneZIndex, syncGroupMemberZOrder, type SceneEntry } from "./model/z-order"
export { arrangeGroup, groupContentBounds, groupImageBounds, groupLayoutGap, unionRects } from "./model/group-layout"
export {
  createGroupResizeSnapshot, minimumMemberFrameSize, resizeGroupMembers,
  type GroupResizeHandle, type GroupResizeSnapshot,
} from "./model/group-resize"
export {
  computePasteDelta, createClipboardSnapshot, instantiateClipboardPaste, pasteCascadeScreenStep, rectsIntersect,
  type ClipboardSnapshot, type PasteResult,
} from "./model/clipboard"
export { applyPlacementDimension } from "./model/dimension-edit"
export { createMemoText, readMemoBodies } from "./model/memo-text"
export { memoInk } from "./model/memo-ink"
export {
  layoutMemoLines, layoutStyledMemoLines, memoLineCapacity,
  type StyledMemoLine, type StyledMemoSegment,
} from "./model/memo-lines"
export {
  tokenizeMarkdown,
  type MarkdownLine, type MarkdownLineKind, type MarkdownToken, type MarkdownTokenKind,
} from "./model/memo-markdown"

export { cropCorner, cropEdge, cropSourceAtFrame, cropToDimension, initialCrop } from "./model/crop"
export {
  maximumQuality, memoSides, validateAsset, validateBorderStyle, validateDocument, validateGroup,
  validateMemoBackgroundColor, validateMemoUpdate, validateOpacity, validatePlacementTimestamp, validateQuality,
} from "./model/validate-document"

export { isValidProjectTitle, recordProjectEdit, validateProject } from "./model/project"
export type { CreateProject, ListProjects, Project, ProjectChange, ProjectDocument, ReadProject } from "./model/project"
export { sortProjects, type ProjectSortOrder } from "./model/sort"
export {
  applyDocumentMutation,
  applyTransientDrafts,
  type DeleteObjectsInput,
  type DocumentMutation,
  type GroupMemberResize,
  type MemoMoveChange,
  type MemoSizeChange,
  type SceneCommitInput,
  type TransientDraft,
} from "./model/mutations"
