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
import { IconButton } from "@/shared/ui"

import { normalizeBadgeLabelDraft } from "../model/border-validation"
import { BorderFields } from "./border-fields"
import "./detail-panels.css"

export type GroupDetailProps = {
  group: ImageGroup
  groupOrder: number
  memberCount: number
  mobile: boolean
  onSaveLabel: (label: string) => Promise<void>
  onSaveBorder: (border: BorderStyle) => Promise<void>
  onArrange: (direction: GroupLayoutDirection) => Promise<void>
  onUngroup: () => Promise<void>
  onDelete: () => Promise<boolean>
}

export function GroupDetail({
  group,
  groupOrder,
  memberCount,
  mobile,
  onSaveLabel,
  onSaveBorder,
  onArrange,
  onUngroup,
  onDelete,
}: GroupDetailProps) {
  const [previousGroupId, setPreviousGroupId] = useState(group.id)
  const [labelDraft, setLabelDraft] = useState<string>()
  const skipNextBlur = useRef(false)

  if (previousGroupId !== group.id) {
    setPreviousGroupId(group.id)
    setLabelDraft(undefined)
  }

  function commitLabel(raw: string) {
    const normalized = normalizeBadgeLabelDraft(raw)
    const saved = normalizeBadgeLabelDraft(group.label ?? "")
    setLabelDraft(undefined)
    if (normalized !== saved) void onSaveLabel(normalized)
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
          value={labelDraft ?? (group.label ?? "")}
          onChange={setLabelDraft}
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
          <IconButton
            className="detail-action-button"
            type="button"
            aria-label="수평 배치"
            onPress={() => { void onArrange("horizontal") }}
          >
            <AlignStartHorizontal aria-hidden="true" />
          </IconButton>
          <IconButton
            className="detail-action-button"
            type="button"
            aria-label="수직 배치"
            onPress={() => { void onArrange("vertical") }}
          >
            <AlignStartVertical aria-hidden="true" />
          </IconButton>
          <IconButton
            className="detail-action-button"
            type="button"
            aria-label="그룹 해제"
            onPress={() => { void onUngroup() }}
          >
            <Ungroup aria-hidden="true" />
          </IconButton>
        </div>
      </section>

      <BorderFields border={resolveBorderStyle(group.border)} onChange={onSaveBorder} />

      {mobile && (
        <section className="detail-group" aria-label="객체 삭제">
          <div className="detail-group-header detail-delete-row">
            <h3 className="detail-group-title">객체 삭제</h3>
            <IconButton
              className="detail-delete-button"
              type="button"
              aria-label="그룹 삭제"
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
