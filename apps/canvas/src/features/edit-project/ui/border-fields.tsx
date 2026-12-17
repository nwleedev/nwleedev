import { useCallback, useId, useState, type KeyboardEvent } from "react"
import { Input } from "react-aria-components/Input"
import { TextField } from "react-aria-components/TextField"

import { maximumBorderWidth, minimumBorderWidth, type BorderStyle } from "@/entities/project"
import { Checkbox, UnitField } from "@/shared/ui"

import { clampBorderWidth, validateBorderWidthInput } from "../model/border-validation"
import { useColorEdit } from "../model/use-color-edit"
import { ColorDisclosure } from "./color-disclosure"
import { FieldError } from "./field-error"

import "./border-fields.css"

const colorSaveFailureMessage = "테두리 색상을 저장하지 못했습니다. 다시 선택해 주세요."

export type BorderFieldsProps = {
  border: BorderStyle
  onChange: (next: BorderStyle) => Promise<void> | void
  presets?: readonly string[]
}

export function BorderFields({ border, onChange, presets }: BorderFieldsProps) {
  const errorId = useId()
  const [widthDraft, setWidthDraft] = useState<string | undefined>(undefined)
  const [widthError, setWidthError] = useState<string | undefined>(undefined)
  const [enabledDraft, setEnabledDraft] = useState<{ base: boolean; value: boolean } | undefined>(undefined)

  const enabled = enabledDraft && enabledDraft.base === border.enabled ? enabledDraft.value : border.enabled
  const displayedWidth = String(clampBorderWidth(border.width))

  const saveColor = useCallback(async (hex: string) => {
    await onChange({
      enabled,
      width: clampBorderWidth(border.width),
      color: hex,
    })
  }, [border.width, enabled, onChange])

  const colorEdit = useColorEdit({
    savedColor: border.color,
    onSave: saveColor,
  })

  function handleEnabledChange(nextEnabled: boolean) {
    setEnabledDraft({ base: border.enabled, value: nextEnabled })
    if (!nextEnabled) {
      setWidthDraft(undefined)
      setWidthError(undefined)
      colorEdit.resetDraft()
    }
    void onChange({
      enabled: nextEnabled,
      width: clampBorderWidth(border.width),
      color: colorEdit.color,
    })
  }

  function handleWidthChange(nextValue: string) {
    setWidthDraft(nextValue)
    const validation = validateBorderWidthInput(nextValue)
    setWidthError(validation.valid ? undefined : validation.message)
  }

  function commitWidth(input: HTMLInputElement) {
    if ((widthDraft === undefined) && !input.validity.badInput) return
    const raw = input.validity.badInput ? "" : (widthDraft ?? input.value)
    const validation = validateBorderWidthInput(raw)
    setWidthDraft(undefined)

    if (validation.valid && (validation.clamped !== undefined)) {
      setWidthError(undefined)
      if (validation.clamped !== border.width) {
        void onChange({
          enabled: border.enabled,
          width: validation.clamped,
          color: colorEdit.color,
        })
      }
      return
    }

    setWidthError(validation.message)
    if (validation.clamped !== undefined) {
      const clampedWidth = clampBorderWidth(validation.clamped)
      if (clampedWidth !== border.width) {
        void onChange({
          enabled: border.enabled,
          width: clampedWidth,
          color: colorEdit.color,
        })
      }
    }
  }

  function handleWidthKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return
    const input = event.currentTarget
    commitWidth(input)
    input.blur()
  }

  function handleColorChangeEnd(hex: string) {
    void colorEdit.commitColor(hex)
  }

  const activeError = widthError ?? (colorEdit.failed ? colorSaveFailureMessage : undefined)

  return (
    <section className="detail-group border-fields" aria-label="테두리">
      <div className="detail-group-header">
        <h3 className="detail-group-title">테두리</h3>
        <Checkbox
          aria-label="테두리 표시"
          isSelected={enabled}
          onChange={handleEnabledChange}
        />
      </div>

      <div className="detail-two-col border-fields-row" data-disabled={!enabled || undefined}>
        <div className="detail-field-stack">
          <span className="detail-caption" aria-hidden="true">굵기</span>
          <TextField
            className="border-width-field"
            aria-label="테두리 굵기"
            value={widthDraft ?? displayedWidth}
            isDisabled={!enabled}
            isInvalid={Boolean(widthError)}
            onChange={handleWidthChange}
          >
            <UnitField unit="px" variant="underline">
              <Input
                className="border-width-input"
                type="number"
                inputMode="numeric"
                min={minimumBorderWidth}
                max={maximumBorderWidth}
                step={1}
                aria-invalid={widthError ? true : undefined}
                aria-describedby={widthError ? errorId : undefined}
                onBlur={({ currentTarget }) => commitWidth(currentTarget)}
                onKeyDown={handleWidthKeyDown}
              />
            </UnitField>
          </TextField>
        </div>

        <div className="detail-field-stack">
          <span className="detail-caption" aria-hidden="true">색상</span>
          <ColorDisclosure
            label="테두리 색상"
            triggerVariant="borderless-hex"
            value={colorEdit.color}
            presets={presets}
            isDisabled={!enabled}
            onChange={colorEdit.previewColor}
            onChangeEnd={handleColorChangeEnd}
          />
        </div>
      </div>

      {activeError !== undefined && (
        <FieldError id={errorId} message={activeError} visible />
      )}
    </section>
  )
}
