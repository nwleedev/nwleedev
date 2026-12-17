export { Editor } from "./ui/editor"
export { EditorLoadError } from "./ui/editor-load-error"
export {
  createInteractionMachine,
  desktopDragSlop,
  touchDragSlop,
  touchLongPressMs,
  type PointerInput,
} from "./model/interaction-machine"
export type { SceneCommitDiff, ScenePreview } from "./model/scene-snapshot"
export { hitTestMarquee, mergeMarqueeSelection, normalizeMarqueeRect } from "./model/hit-test"
export { fitViewport, zoomAt, zoomTo, type Point, type Viewport } from "./model/viewport"
export { emptySelection, selectSingle, type SelectionState } from "./model/selection"
export { createCameraStore, formatZoomLabel, useCameraScale, type CameraStore } from "./model/camera-store"
export { createPreviewStore, type PreviewStore } from "./model/preview-store"
export { retainOriginals, useRetainOriginals } from "./model/use-original"
export {
  computeObjectTrayPosition,
  computeTraySafeArea,
  defaultTrayEdgeGap,
  defaultTrayGap,
  type TrayObstacles,
  type TrayPlacement,
  type TrayPositionInput,
  type TrayPositionResult,
  type TraySafeArea,
} from "./model/tray-position"
export { observePhotoPaint, registerPhotoPaint } from "./model/photo-paint"
export { isOpaqueOriginal, recognizeOpaqueOriginal } from "./model/original-opacity"
