import {
  ClipboardPaste,
  Group,
  Hand,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  StickyNote,
  Ungroup,
  X,
} from "lucide-react"
import { createContext, memo, useContext, type ReactNode } from "react"
import { ToggleButton } from "react-aria-components/ToggleButton"
import { ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup"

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

export type MobileMultiSelectExitProps = {
  onPress: () => void
}

export const MobileMultiSelectExit = memo(function MobileMultiSelectExit({ onPress }: MobileMultiSelectExitProps) {
  return (
    <IconButton
      className="editor-mobile-multiselect-exit"
      type="button"
      aria-label="다중 선택 종료"
      onPress={onPress}
    >
      <X aria-hidden="true" />
    </IconButton>
  )
})

export type MobilePasteToolProps = {
  hasClipboard: boolean
  onPress: () => void
}

export const MobilePasteTool = memo(function MobilePasteTool({ hasClipboard, onPress }: MobilePasteToolProps) {
  if (!hasClipboard) return null

  return (
    <IconButton
      className="editor-mobile-paste"
      type="button"
      aria-label="붙여넣기"
      onPress={onPress}
    >
      <ClipboardPaste aria-hidden="true" />
    </IconButton>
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
