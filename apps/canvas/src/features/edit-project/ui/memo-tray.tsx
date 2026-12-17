import { ToggleButton } from "react-aria-components/ToggleButton"
import { Copy, Pencil, SlidersHorizontal } from "lucide-react"

import { defaultMemoBackgroundColor, type Memo } from "@/entities/project"
import { IconButton, Tooltip } from "@/shared/ui"

import { useColorEdit } from "../model/use-color-edit"
import { ColorDisclosure } from "./color-disclosure"
import "./detail-panels.css"

const memoBackgroundPresets = [
  "#FFFCF8",
  "#FEF3C7",
  "#E0F2FE",
  "#FCE7F3",
  "#DCFCE7",
  "#1F1C22",
  "#161B26",
] as const

export type MemoTrayProps = {
  memo: Memo
  detailOpen: boolean
  onEdit: () => void
  onSaveBackgroundColor: (hex: string) => Promise<number | undefined | void>
  onPreviewColor?: (hex: string | undefined) => void
  onCopy: () => void
  onToggleDetail: () => void
}

export function MemoTray({
  memo,
  detailOpen,
  onEdit,
  onSaveBackgroundColor,
  onPreviewColor,
  onCopy,
  onToggleDetail,
}: MemoTrayProps) {
  const savedColor = memo.backgroundColor ?? defaultMemoBackgroundColor
  const colorEdit = useColorEdit({
    savedColor,
    onSave: onSaveBackgroundColor,
    onPreview: onPreviewColor,
  })

  return (
    <div className="object-tray" role="toolbar" aria-label="메모 도구">
      <Tooltip label="메모 편집" placement="top">
        <IconButton
          className="object-tray-button"
          type="button"
          aria-label="메모 편집"
          onPress={onEdit}
        >
          <Pencil aria-hidden="true" />
        </IconButton>
      </Tooltip>

      <span className="object-tray-divider" aria-hidden="true" />

      <ColorDisclosure
        label="메모 배경색"
        triggerVariant="tray-swatch"
        value={colorEdit.color}
        presets={memoBackgroundPresets}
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
