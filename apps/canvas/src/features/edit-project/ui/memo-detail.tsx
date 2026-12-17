import { useId, useRef, useState, type KeyboardEvent } from "react"
import { Input } from "react-aria-components/Input"
import { TextField } from "react-aria-components/TextField"
import { Trash2 } from "lucide-react"

import {
  defaultMemoBackgroundColor,
  defaultMemoFontSize,
  maximumMemoFontSize,
  minimumMemoFontSize,
  validateMemoFontSize,
  type Memo,
  type MemoUpdate,
} from "@/entities/project"
import { IconButton, UnitField } from "@/shared/ui"

import { useColorEdit } from "../model/use-color-edit"
import { ColorDisclosure } from "./color-disclosure"
import { FieldError } from "./field-error"
import { MemoField } from "./memo-field"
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

export type MemoDetailProps = {
  memo: Memo
  savedUpdates: readonly MemoUpdate[]
  mobile: boolean
  onSaveFontSize: (fontSize: number) => Promise<number | undefined | void>
  onSaveBackgroundColor: (hex: string) => Promise<number | undefined | void>
  onPreviewColor?: (hex: string | undefined) => void
  onDelete: () => Promise<boolean>
}

export function MemoDetail({
  memo,
  savedUpdates,
  mobile,
  onSaveFontSize,
  onSaveBackgroundColor,
  onPreviewColor,
  onDelete,
}: MemoDetailProps) {
  const savedFontSize = memo.fontSize ?? defaultMemoFontSize
  const savedColor = memo.backgroundColor ?? defaultMemoBackgroundColor
  const [previousMemoId, setPreviousMemoId] = useState(memo.id)
  const [previousSavedFontSize, setPreviousSavedFontSize] = useState(savedFontSize)
  const [fontSizeDraft, setFontSizeDraft] = useState<string>()
  const [invalidFontSize, setInvalidFontSize] = useState(false)
  const skipNextBlur = useRef(false)
  const fontSizeCommitToken = useRef(0)
  const errorId = useId()

  if (previousMemoId !== memo.id) {
    setPreviousMemoId(memo.id)
    setPreviousSavedFontSize(savedFontSize)
    setFontSizeDraft(undefined)
    setInvalidFontSize(false)
  } else if (previousSavedFontSize !== savedFontSize) {
    setPreviousSavedFontSize(savedFontSize)
    if (fontSizeDraft === String(savedFontSize)) {
      setFontSizeDraft(undefined)
    }
  }

  const colorEdit = useColorEdit({
    savedColor,
    onSave: onSaveBackgroundColor,
    onPreview: onPreviewColor,
  })

  function handleFontSizeChange(value: string) {
    fontSizeCommitToken.current += 1
    setFontSizeDraft(value)
  }

  function commitFontSize(raw: string) {
    const trimmed = raw.trim()
    const parsed = trimmed.length > 0 ? Number(trimmed) : Number.NaN
    try {
      validateMemoFontSize(parsed)
    } catch {
      setInvalidFontSize(true)
      setFontSizeDraft(undefined)
      return
    }
    setInvalidFontSize(false)
    if (parsed === savedFontSize) {
      setFontSizeDraft(undefined)
      return
    }
    const token = fontSizeCommitToken.current + 1
    fontSizeCommitToken.current = token
    setFontSizeDraft(String(parsed))
    void Promise.resolve(onSaveFontSize(parsed)).catch(() => {
      if (fontSizeCommitToken.current === token) setFontSizeDraft(undefined)
    })
  }

  function handleFontSizeBlur() {
    if (skipNextBlur.current) {
      skipNextBlur.current = false
      return
    }
    if (fontSizeDraft !== undefined) commitFontSize(fontSizeDraft)
  }

  function handleFontSizeKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if ((event.key !== "Enter") || event.nativeEvent.isComposing) return
    if (fontSizeDraft !== undefined) {
      skipNextBlur.current = true
      commitFontSize(fontSizeDraft)
    }
    event.currentTarget.blur()
  }

  return (
    <div className="detail-groups">
      <section className="detail-group" aria-label="메모">
        <h3 className="detail-group-title">메모</h3>
        <div className="memo-detail-editor">
          <MemoField
            memoId={memo.id}
            fontSize={memo.fontSize}
            backgroundColor={colorEdit.color}
            savedUpdates={savedUpdates}
            surfaceMode="detail"
          />
        </div>
      </section>

      <section className="detail-group" aria-label="스타일">
        <h3 className="detail-group-title">스타일</h3>
        <div className="detail-two-col memo-style-fields">
          <TextField
            className="detail-field-stack"
            aria-label="메모 글자 크기 (px)"
            value={fontSizeDraft ?? String(savedFontSize)}
            onChange={handleFontSizeChange}
          >
            <span className="detail-caption" aria-hidden="true">글자 크기</span>
            <UnitField unit="px" variant="underline">
              <Input
                className="control-field"
                type="number"
                min={minimumMemoFontSize}
                max={maximumMemoFontSize}
                step={1}
                aria-invalid={invalidFontSize ? true : undefined}
                aria-describedby={invalidFontSize ? errorId : undefined}
                onBlur={handleFontSizeBlur}
                onKeyDown={handleFontSizeKeyDown}
              />
            </UnitField>
          </TextField>

          <div className="detail-field-stack">
            <span className="detail-caption" aria-hidden="true">배경색</span>
            <ColorDisclosure
              label="메모 배경색"
              triggerVariant="borderless-hex"
              value={colorEdit.color}
              presets={memoBackgroundPresets}
              onChange={colorEdit.previewColor}
              onChangeEnd={(hex) => { void colorEdit.commitColor(hex) }}
            />
          </div>

          <FieldError
            id={errorId}
            message={`${minimumMemoFontSize}px 이상 ${maximumMemoFontSize}px 이하의 정수를 입력해 주세요.`}
            visible={invalidFontSize}
          />
        </div>
      </section>

      {mobile && (
        <section className="detail-group" aria-label="객체 삭제">
          <div className="detail-group-header detail-delete-row">
            <h3 className="detail-group-title">객체 삭제</h3>
            <IconButton
              className="detail-delete-button"
              type="button"
              aria-label="메모 삭제"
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
