import { useCallback } from "react"
import { ToggleButton } from "react-aria-components/ToggleButton"
import { AlignStartHorizontal, AlignStartVertical, Copy, SlidersHorizontal, Ungroup } from "lucide-react"

import {
  resolveBorderStyle,
  type BorderStyle,
  type GroupLayoutDirection,
  type ImageGroup,
} from "@/entities/project"
import { IconButton, Tooltip } from "@/shared/ui"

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

export type GroupTrayProps = {
  group: ImageGroup
  detailOpen: boolean
  onArrange: (direction: GroupLayoutDirection) => Promise<number | undefined | void>
  onSaveBorder: (border: BorderStyle) => Promise<number | undefined | void>
  onPreviewColor?: (hex: string | undefined) => void
  onCopy: () => void
  onUngroup: () => Promise<boolean | undefined | void>
  onToggleDetail: () => void
}

export function GroupTray({
  group,
  detailOpen,
  onArrange,
  onSaveBorder,
  onPreviewColor,
  onCopy,
  onUngroup,
  onToggleDetail,
}: GroupTrayProps) {
  const border = resolveBorderStyle(group.border)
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

  return (
    <div className="object-tray" role="toolbar" aria-label="그룹 도구">
      <Tooltip label="수평 배치" placement="top">
        <IconButton
          className="object-tray-button"
          type="button"
          aria-label="수평 배치"
          onPress={() => { void onArrange("horizontal") }}
        >
          <AlignStartHorizontal aria-hidden="true" />
        </IconButton>
      </Tooltip>

      <Tooltip label="수직 배치" placement="top">
        <IconButton
          className="object-tray-button"
          type="button"
          aria-label="수직 배치"
          onPress={() => { void onArrange("vertical") }}
        >
          <AlignStartVertical aria-hidden="true" />
        </IconButton>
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

      <Tooltip label="그룹 해제" placement="top">
        <IconButton
          className="object-tray-button"
          type="button"
          aria-label="그룹 해제"
          onPress={() => { void onUngroup() }}
        >
          <Ungroup aria-hidden="true" />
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
