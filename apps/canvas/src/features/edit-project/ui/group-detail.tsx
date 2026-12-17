import { useRef, useState, type KeyboardEvent } from "react"
import { Input } from "react-aria-components/Input"
import { TextField } from "react-aria-components/TextField"
import { AlignStartHorizontal, AlignStartVertical, Trash2, Ungroup } from "lucide-react"

import {
  resolveBorderStyle,
  type BorderStyle,
  type GroupLayoutDirection,
  type ImageGroup,
} from "@/entities/project"
import { IconButton, Tooltip } from "@/shared/ui"

import { normalizeBadgeLabelDraft } from "../model/border-validation"
import { BorderFields } from "./border-fields"
import "./detail-panels.css"

export type GroupDetailProps = {
  group: ImageGroup
  groupOrder: number
  memberCount: number
  mobile: boolean
  onSaveLabel: (label: string) => Promise<number | undefined | void>
  onSaveBorder: (border: BorderStyle) => Promise<number | undefined | void>
  onPreviewColor?: (hex: string | undefined) => void
  onArrange: (direction: GroupLayoutDirection) => Promise<number | undefined | void>
  onUngroup: () => Promise<boolean | undefined | void>
  onDelete: () => Promise<boolean>
}

export function GroupDetail({
  group,
  groupOrder,
  memberCount,
  mobile,
  onSaveLabel,
  onSaveBorder,
  onPreviewColor,
  onArrange,
  onUngroup,
  onDelete,
}: GroupDetailProps) {
  const savedLabel = group.label ?? ""
  const [previousGroupId, setPreviousGroupId] = useState(group.id)
  const [previousSavedLabel, setPreviousSavedLabel] = useState(savedLabel)
  const [labelDraft, setLabelDraft] = useState<string>()
  const skipNextBlur = useRef(false)
  const labelCommitToken = useRef(0)

  if (previousGroupId !== group.id) {
    setPreviousGroupId(group.id)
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
        <div className="detail-group-header">
          <h3 className="detail-group-title">라벨</h3>
          <span className="detail-caption">{memberCount}개</span>
        </div>
        <TextField
          aria-label="그룹 라벨"
          value={labelDraft ?? savedLabel}
          onChange={handleLabelChange}
        >
          <Input
            className="underline-input"
            placeholder={`그룹 ${groupOrder}`}
            onBlur={handleLabelBlur}
            onKeyDown={handleLabelKeyDown}
          />
        </TextField>
      </section>

      <section className="detail-group" aria-label="배치">
        <h3 className="detail-group-title">배치</h3>
        <div className="group-arrange-actions">
          <Tooltip label="수평 배치" placement="top">
            <IconButton
              className="detail-action-button"
              type="button"
              aria-label="수평 배치"
              onPress={() => { void onArrange("horizontal") }}
            >
              <AlignStartHorizontal aria-hidden="true" />
            </IconButton>
          </Tooltip>
          <Tooltip label="수직 배치" placement="top">
            <IconButton
              className="detail-action-button"
              type="button"
              aria-label="수직 배치"
              onPress={() => { void onArrange("vertical") }}
            >
              <AlignStartVertical aria-hidden="true" />
            </IconButton>
          </Tooltip>
          <Tooltip label="그룹 해제" placement="top">
            <IconButton
              className="detail-action-button"
              type="button"
              aria-label="그룹 해제"
              onPress={() => { void onUngroup() }}
            >
              <Ungroup aria-hidden="true" />
            </IconButton>
          </Tooltip>
        </div>
      </section>

      <BorderFields
        border={resolveBorderStyle(group.border)}
        onChange={onSaveBorder}
        onPreviewColor={onPreviewColor}
      />

      {mobile && (
        <section className="detail-group" aria-label="객체 삭제">
          <div className="detail-group-header detail-delete-row">
            <h3 className="detail-group-title">객체 삭제</h3>
            <Tooltip label="그룹 삭제" placement="top">
              <IconButton
                className="detail-delete-button"
                type="button"
                aria-label="그룹 삭제"
                onPress={() => { void onDelete() }}
              >
                <Trash2 aria-hidden="true" />
              </IconButton>
            </Tooltip>
          </div>
        </section>
      )}
    </div>
  )
}
