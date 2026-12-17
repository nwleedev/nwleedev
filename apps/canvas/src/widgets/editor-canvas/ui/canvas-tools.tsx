import {
  AlignStartHorizontal,
  AlignStartVertical,
  Check,
  ClipboardPaste,
  Copy,
  Crop,
  Group,
  Hand,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  Ungroup,
  X,
} from "lucide-react"
import { createContext, memo, useContext, type ReactNode, type Ref } from "react"
import { ToggleButton } from "react-aria-components/ToggleButton"
import { ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup"

import type { GroupLayoutDirection } from "@/entities/project"
import { IconButton, Tooltip } from "@/shared/ui"

import { useZoomLabel, type CameraStore } from "../model/camera-store"

export const HideModeTooltipsContext = createContext(false)

export type CanvasModeProps = {
  hand: boolean
  hideTooltips?: boolean
  onChange: (hand: boolean) => void
}

export const CanvasMode = memo(function CanvasMode({ hand, hideTooltips = false, onChange }: CanvasModeProps) {
  const hiddenByContext = useContext(HideModeTooltipsContext)
  const tooltipDisabled = hideTooltips || hiddenByContext

  return (
    <ToggleButtonGroup
      className="editor-mode"
      aria-label="캔버스 조작 도구"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={hand ? ["hand"] : ["select"]}
      onSelectionChange={(keys) => onChange(keys.has("hand"))}
    >
      <Tooltip label="선택" isDisabled={tooltipDisabled}>
        <ToggleButton id="select" aria-label="선택">
          <MousePointer2 aria-hidden="true" />
          <span className="editor-tool-label">선택</span>
        </ToggleButton>
      </Tooltip>
      <Tooltip label="화면 이동" isDisabled={tooltipDisabled}>
        <ToggleButton id="hand" aria-label="화면 이동">
          <Hand aria-hidden="true" />
          <span className="editor-tool-label">화면 이동</span>
        </ToggleButton>
      </Tooltip>
    </ToggleButtonGroup>
  )
})

export type CanvasZoomProps = {
  cameraStore: CameraStore
  onZoom: (inward: boolean) => void
  children: ReactNode
}

export const CanvasZoom = memo(function CanvasZoom({ cameraStore, onZoom, children }: CanvasZoomProps) {
  const label = useZoomLabel(cameraStore)

  return (
    <div className="editor-zoom" role="group" aria-label="캔버스 확대 및 축소">
      <Tooltip label="축소">
        <IconButton type="button" aria-label="축소" onPress={() => onZoom(false)}>
          <Minus aria-hidden="true" />
        </IconButton>
      </Tooltip>
      <output aria-label="확대율">{label}</output>
      <Tooltip label="확대">
        <IconButton type="button" aria-label="확대" onPress={() => onZoom(true)}>
          <Plus aria-hidden="true" />
        </IconButton>
      </Tooltip>
      {children}
    </div>
  )
})

export type CanvasFitProps = {
  onPress: () => void
}

export const CanvasFit = memo(function CanvasFit({ onPress }: CanvasFitProps) {
  return (
    <Tooltip label="전체 보기">
      <IconButton type="button" aria-label="전체 보기" onPress={onPress}>
        <Maximize aria-hidden="true" />
      </IconButton>
    </Tooltip>
  )
})

export type MobilePasteToolProps = {
  count: number
  onPress: () => void
  onClear: () => void
}

export const MobilePasteTool = memo(function MobilePasteTool({
  count,
  onPress,
  onClear,
}: MobilePasteToolProps) {
  if (count <= 0) return null

  return (
    <div className="editor-mobile-paste-bar" role="group" aria-label="붙여넣기 도구">
      <IconButton
        className="editor-mobile-paste-trigger"
        type="button"
        aria-label="붙여넣기"
        onPress={onPress}
      >
        <ClipboardPaste aria-hidden="true" />
        <span className="editor-mobile-paste-count">{count}</span>
      </IconButton>
      <IconButton
        className="editor-mobile-paste-clear"
        type="button"
        aria-label="복사 항목 비우기"
        onPress={onClear}
      >
        <X aria-hidden="true" />
      </IconButton>
    </div>
  )
})

export type MobileImageDockProps = {
  detailTriggerRef: Ref<HTMLButtonElement>
  detailOpen: boolean
  onCrop: () => void
  onToggleDetail: () => void
  onCopy: () => void
  onDelete: () => void
  onDeselect: () => void
}

export const MobileImageDock = memo(function MobileImageDock({
  detailTriggerRef,
  detailOpen,
  onCrop,
  onToggleDetail,
  onCopy,
  onDelete,
  onDeselect,
}: MobileImageDockProps) {
  return (
    <div className="editor-mobile-context-bar" role="group" aria-label="이미지 편집 도구">
      <IconButton type="button" aria-label="자르기" onPress={onCrop}>
        <Crop aria-hidden="true" />
      </IconButton>
      <IconButton
        ref={detailTriggerRef}
        className="editor-properties-trigger"
        type="button"
        aria-label="상세"
        aria-expanded={detailOpen}
        aria-controls="editor-inspector"
        onPress={onToggleDetail}
      >
        <SlidersHorizontal aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="복사" onPress={onCopy}>
        <Copy aria-hidden="true" />
      </IconButton>
      <IconButton
        className="editor-mobile-danger"
        type="button"
        aria-label="삭제"
        onPress={onDelete}
      >
        <Trash2 aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="선택 해제" onPress={onDeselect}>
        <X aria-hidden="true" />
      </IconButton>
    </div>
  )
})

export type MobileGroupDockProps = {
  detailTriggerRef: Ref<HTMLButtonElement>
  detailOpen: boolean
  onArrange: (direction: GroupLayoutDirection) => void
  onToggleDetail: () => void
  onUngroup: () => void
  onCopy: () => void
  onDeselect: () => void
}

export const MobileGroupDock = memo(function MobileGroupDock({
  detailTriggerRef,
  detailOpen,
  onArrange,
  onToggleDetail,
  onUngroup,
  onCopy,
  onDeselect,
}: MobileGroupDockProps) {
  return (
    <div className="editor-mobile-context-bar" role="group" aria-label="그룹 편집 도구">
      <IconButton type="button" aria-label="수평 배치" onPress={() => onArrange("horizontal")}>
        <AlignStartHorizontal aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="수직 배치" onPress={() => onArrange("vertical")}>
        <AlignStartVertical aria-hidden="true" />
      </IconButton>
      <IconButton
        ref={detailTriggerRef}
        className="editor-properties-trigger"
        type="button"
        aria-label="상세"
        aria-expanded={detailOpen}
        aria-controls="editor-inspector"
        onPress={onToggleDetail}
      >
        <SlidersHorizontal aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="그룹 해제" onPress={onUngroup}>
        <Ungroup aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="복사" onPress={onCopy}>
        <Copy aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="선택 해제" onPress={onDeselect}>
        <X aria-hidden="true" />
      </IconButton>
    </div>
  )
})

export type MobileMemoDockProps = {
  backgroundColor: string
  detailTriggerRef: Ref<HTMLButtonElement>
  detailOpen: boolean
  onOpenColor: () => void
  onToggleDetail: () => void
  onCopy: () => void
  onDelete: () => void
  onDeselect: () => void
}

export const MobileMemoDock = memo(function MobileMemoDock({
  backgroundColor,
  detailTriggerRef,
  detailOpen,
  onOpenColor,
  onToggleDetail,
  onCopy,
  onDelete,
  onDeselect,
}: MobileMemoDockProps) {
  return (
    <div className="editor-mobile-context-bar" role="group" aria-label="메모 편집 도구">
      <IconButton type="button" aria-label="메모 배경색" onPress={onOpenColor}>
        <span
          className="editor-mobile-swatch-dot"
          style={{ backgroundColor }}
          aria-hidden="true"
        />
      </IconButton>
      <IconButton
        ref={detailTriggerRef}
        className="editor-properties-trigger"
        type="button"
        aria-label="상세"
        aria-expanded={detailOpen}
        aria-controls="editor-inspector"
        onPress={onToggleDetail}
      >
        <SlidersHorizontal aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="복사" onPress={onCopy}>
        <Copy aria-hidden="true" />
      </IconButton>
      <IconButton
        className="editor-mobile-danger"
        type="button"
        aria-label="삭제"
        onPress={onDelete}
      >
        <Trash2 aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="선택 해제" onPress={onDeselect}>
        <X aria-hidden="true" />
      </IconButton>
    </div>
  )
})

export type MobileMultiDockProps = {
  count: number
  canCreateGroup: boolean
  onGroup: () => void
  onCopy: () => void
  onDelete: () => void
  onExit: () => void
}

export const MobileMultiDock = memo(function MobileMultiDock({
  count,
  canCreateGroup,
  onGroup,
  onCopy,
  onDelete,
  onExit,
}: MobileMultiDockProps) {
  const groupCreateClasses = ["editor-mobile-group-create"]
  if (canCreateGroup) groupCreateClasses.push("editor-mobile-primary")
  const groupCreateClassName = groupCreateClasses.join(" ")

  return (
    <div className="editor-mobile-context-bar" role="group" aria-label="다중 선택 도구">
      <output className="editor-mobile-multi-count" aria-label="선택 개수">{count}</output>
      <IconButton
        className={groupCreateClassName}
        type="button"
        aria-label="그룹 만들기"
        isDisabled={!canCreateGroup}
        onPress={onGroup}
      >
        <Group aria-hidden="true" />
      </IconButton>
      <IconButton
        type="button"
        aria-label="복사"
        isDisabled={count === 0}
        onPress={onCopy}
      >
        <Copy aria-hidden="true" />
      </IconButton>
      <IconButton
        className="editor-mobile-danger"
        type="button"
        aria-label="삭제"
        isDisabled={count === 0}
        onPress={onDelete}
      >
        <Trash2 aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="다중 선택 종료" onPress={onExit}>
        <X aria-hidden="true" />
      </IconButton>
    </div>
  )
})

export type MobileCropDockProps = {
  isOriginalSize: boolean
  onReset: () => void
  onCancel: () => void
  onApply: () => void
}

export const MobileCropDock = memo(function MobileCropDock({
  isOriginalSize,
  onReset,
  onCancel,
  onApply,
}: MobileCropDockProps) {
  return (
    <div className="editor-mobile-context-bar" role="group" aria-label="이미지 자르기 도구">
      <IconButton
        type="button"
        aria-label="원본 크기로 되돌리기"
        isDisabled={isOriginalSize}
        onPress={onReset}
      >
        <RotateCcw aria-hidden="true" />
      </IconButton>
      <IconButton type="button" aria-label="자르기 취소" onPress={onCancel}>
        <X aria-hidden="true" />
      </IconButton>
      <IconButton
        className="editor-mobile-primary"
        type="button"
        aria-label="자르기 완료"
        onPress={onApply}
      >
        <Check aria-hidden="true" />
      </IconButton>
    </div>
  )
})

export type MemoCreateToolProps = {
  isDisabled?: boolean
  onPress: () => void
}

export const MemoCreateTool = memo(function MemoCreateTool({ isDisabled, onPress }: MemoCreateToolProps) {
  return (
    <Tooltip label="메모 추가" isDisabled={isDisabled}>
      <IconButton
        className="editor-memo-create"
        type="button"
        aria-label="메모 추가"
        isDisabled={isDisabled}
        onPress={onPress}
      >
        <StickyNote aria-hidden="true" />
        <span className="editor-tool-label">메모 추가</span>
      </IconButton>
    </Tooltip>
  )
})

export type GroupActionToolProps = {
  mode: "group" | "ungroup"
  isDisabled?: boolean
  onPress: () => void
}

export const GroupActionTool = memo(function GroupActionTool({
  mode,
  isDisabled,
  onPress,
}: GroupActionToolProps) {
  const isGroup = mode === "group"
  const label = isGroup ? "그룹 만들기" : "그룹 해제"

  return (
    <Tooltip label={label} isDisabled={isDisabled}>
      <IconButton
        className="editor-group-action"
        type="button"
        aria-label={label}
        isDisabled={isDisabled}
        onPress={onPress}
      >
        {isGroup ? <Group aria-hidden="true" /> : <Ungroup aria-hidden="true" />}
        <span className="editor-tool-label">{label}</span>
      </IconButton>
    </Tooltip>
  )
})
