import { useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { Input } from "react-aria-components/Input"
import { TextField } from "react-aria-components/TextField"
import { Trash2 } from "lucide-react"

import {
  resolveBorderStyle,
  type Asset,
  type BorderStyle,
  type Placement,
  type PlacementResizeMode,
} from "@/entities/project"
import { IconButton } from "@/shared/ui"

import { normalizeBadgeLabelDraft } from "../model/border-validation"
import type { SaveDimensions } from "../model/use-image-dimensions"
import { BorderFields } from "./border-fields"
import { ImageOpacity } from "./image-opacity"
import { ImageSize } from "./image-size"
import "./detail-panels.css"

export type ImageDetailProps = {
  original: Asset
  placement: Placement
  mode: PlacementResizeMode
  mobile: boolean
  deletionPending: boolean
  onSaveGeometry: SaveDimensions
  onModeChange: (mode: PlacementResizeMode) => void
  onSaveLabel: (label: string) => Promise<number | undefined | void>
  onSaveBorder: (border: BorderStyle) => Promise<number | undefined | void>
  onPreviewColor?: (hex: string | undefined) => void
  onDelete: () => Promise<boolean>
  qualitySlot?: ReactNode
}

export function ImageDetail({
  original,
  placement,
  mode,
  mobile,
  deletionPending,
  onSaveGeometry,
  onModeChange,
  onSaveLabel,
  onSaveBorder,
  onPreviewColor,
  onDelete,
  qualitySlot,
}: ImageDetailProps) {
  const savedLabel = placement.label ?? ""
  const [previousPlacementId, setPreviousPlacementId] = useState(placement.id)
  const [previousSavedLabel, setPreviousSavedLabel] = useState(savedLabel)
  const [labelDraft, setLabelDraft] = useState<string>()
  const skipNextBlur = useRef(false)
  const labelCommitToken = useRef(0)

  if (previousPlacementId !== placement.id) {
    setPreviousPlacementId(placement.id)
    setPreviousSavedLabel(savedLabel)
    setLabelDraft(undefined)
  } else if (previousSavedLabel !== savedLabel) {
    setPreviousSavedLabel(savedLabel)
    if (labelDraft === savedLabel) {
      setLabelDraft(undefined)
    }
  }

  function handleLabelChange(value: string) {
    labelCommitToken.current += 1
    setLabelDraft(value)
  }

  function commitLabel(raw: string) {
    const normalized = normalizeBadgeLabelDraft(raw)
    const saved = normalizeBadgeLabelDraft(savedLabel)
    if (normalized === saved) {
      setLabelDraft(undefined)
      return
    }
    const token = labelCommitToken.current + 1
    labelCommitToken.current = token
    setLabelDraft(normalized)
    void Promise.resolve(onSaveLabel(normalized)).catch(() => {
      if (labelCommitToken.current === token) setLabelDraft(undefined)
    })
  }

  function handleLabelBlur() {
    if (skipNextBlur.current) {
      skipNextBlur.current = false
      return
    }
    if (labelDraft !== undefined) commitLabel(labelDraft)
  }

  function handleLabelKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if ((event.key !== "Enter") || event.nativeEvent.isComposing) return
    if (labelDraft !== undefined) {
      skipNextBlur.current = true
      commitLabel(labelDraft)
    }
    event.currentTarget.blur()
  }

  return (
    <div className="detail-groups">
      <section className="detail-group" aria-label="라벨">
        <h3 className="detail-group-title">라벨</h3>
        <TextField
          aria-label="이미지 라벨"
          value={labelDraft ?? savedLabel}
          onChange={handleLabelChange}
        >
          <Input
            className="underline-input"
            placeholder={String(placement.registrationOrder ?? 1)}
            onBlur={handleLabelBlur}
            onKeyDown={handleLabelKeyDown}
          />
        </TextField>
      </section>

      <ImageSize
        original={original}
        placement={placement}
        mode={mode}
        mobile={mobile}
        save={onSaveGeometry}
        onModeChange={onModeChange}
      />

      <BorderFields
        border={resolveBorderStyle(placement.border)}
        onChange={onSaveBorder}
        onPreviewColor={onPreviewColor}
      />

      <section className="detail-group" aria-label="품질">
        <h3 className="detail-group-title">품질</h3>
        <div className="detail-quality-layout">
          <ImageOpacity placement={placement} />
          {qualitySlot}
        </div>
      </section>

      {mobile && (
        <section className="detail-group" aria-label="객체 삭제">
          <div className="detail-group-header detail-delete-row">
            <h3 className="detail-group-title">객체 삭제</h3>
            <IconButton
              className="detail-delete-button"
              type="button"
              aria-label="객체 삭제"
              isDisabled={deletionPending}
              onPress={() => { void onDelete() }}
            >
              <Trash2 aria-hidden="true" />
            </IconButton>
          </div>
        </section>
      )}
    </div>
  )
}
