import { useCallback } from "react"
import { ToggleButton } from "react-aria-components/ToggleButton"
import { Copy, Crop, Lock, LockOpen, SlidersHorizontal } from "lucide-react"

import {
  resolveBorderStyle,
  type BorderStyle,
  type Placement,
  type PlacementResizeMode,
} from "@/entities/project"
import { IconButton, ToggleButtonGroup, ToggleButtonItem, Tooltip } from "@/shared/ui"

import { useColorEdit } from "../model/use-color-edit"
import { ColorDisclosure } from "./color-disclosure"
import "./detail-panels.css"

const borderColorPresets = [
  "#000000",
  "#FFFFFF",
  "#EE5165",
  "#27232B",
  "#2563EB",
  "#16A34A",
  "#D97706",
] as const

export type ImageTrayProps = {
  placement: Placement
  mode: PlacementResizeMode
  detailOpen: boolean
  onModeChange: (mode: PlacementResizeMode) => void
  onSaveBorder: (border: BorderStyle) => Promise<number | undefined | void>
  onPreviewColor?: (hex: string | undefined) => void
  onCopy: () => void
  onToggleDetail: () => void
}

export function ImageTray({
  placement,
  mode,
  detailOpen,
  onModeChange,
  onSaveBorder,
  onPreviewColor,
  onCopy,
  onToggleDetail,
}: ImageTrayProps) {
  const border = resolveBorderStyle(placement.border)
  const borderWidth = border.width
  const saveBorderColor = useCallback(
    (hex: string) => onSaveBorder({ enabled: true, width: borderWidth, color: hex }),
    [borderWidth, onSaveBorder],
  )
  const colorEdit = useColorEdit({
    savedColor: border.color,
    onSave: saveBorderColor,
    onPreview: onPreviewColor,
  })
  const resizeSelectedKeys = mode === "crop" ? [] : [mode]

  function handleResizeModeChange(keys: Set<string>) {
    if (keys.has("ratio")) {
      onModeChange("ratio")
      return
    }
    if (keys.has("free")) onModeChange("free")
  }

  return (
    <div className="object-tray" role="toolbar" aria-label="이미지 도구">
      <ToggleButtonGroup
        aria-label="크기 조절 유형"
        density="compact"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={resizeSelectedKeys}
        onSelectionChange={handleResizeModeChange}
      >
        <Tooltip label="비율 유지" placement="top">
          <ToggleButtonItem id="ratio" aria-label="비율 유지">
            <Lock aria-hidden="true" />
          </ToggleButtonItem>
        </Tooltip>
        <Tooltip label="비율 유지하지 않음" placement="top">
          <ToggleButtonItem id="free" aria-label="비율 유지하지 않음">
            <LockOpen aria-hidden="true" />
          </ToggleButtonItem>
        </Tooltip>
      </ToggleButtonGroup>

      <Tooltip label="자르기" placement="top">
        <ToggleButton
          className="object-tray-button"
          aria-label="자르기"
          isSelected={mode === "crop"}
          onChange={(selected) => onModeChange(selected ? "crop" : "ratio")}
        >
          <Crop aria-hidden="true" />
        </ToggleButton>
      </Tooltip>

      <span className="object-tray-divider" aria-hidden="true" />

      <ColorDisclosure
        label="테두리 색상"
        triggerVariant="tray-swatch"
        value={colorEdit.color}
        presets={borderColorPresets}
        onChange={colorEdit.previewColor}
        onChangeEnd={(hex) => { void colorEdit.commitColor(hex) }}
      />

      <span className="object-tray-divider" aria-hidden="true" />

      <Tooltip label="복사" placement="top">
        <IconButton
          className="object-tray-button"
          type="button"
          aria-label="복사"
          onPress={onCopy}
        >
          <Copy aria-hidden="true" />
        </IconButton>
      </Tooltip>

      <Tooltip label="상세" placement="top">
        <ToggleButton
          className="object-tray-button"
          aria-label="상세"
          isSelected={detailOpen}
          onChange={() => onToggleDetail()}
        >
          <SlidersHorizontal aria-hidden="true" />
        </ToggleButton>
      </Tooltip>
    </div>
  )
}
