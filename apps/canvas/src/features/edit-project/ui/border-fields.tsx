import { useCallback, useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent } from "react"
import { Input } from "react-aria-components/Input"
import { TextField } from "react-aria-components/TextField"

import { maximumBorderWidth, minimumBorderWidth, type BorderStyle } from "@/entities/project"
import { normalizeHexColor } from "@/shared/color"
import { Checkbox, UnitField } from "@/shared/ui"

import { useBorder } from "../model/use-border"
import { ColorDisclosure } from "./color-disclosure"
import { FieldError } from "./field-error"

import "./border-fields.css"

export type BorderFieldsProps = {
  border: BorderStyle
  onChange: (next: BorderStyle) => Promise<number | undefined | void> | void
  onPreviewColor?: (hex: string | undefined) => void
  presets?: readonly string[]
}

export function BorderFields({ border, onChange, onPreviewColor, presets }: BorderFieldsProps) {
  const errorId = useId()
  const skipNextBlur = useRef(false)
  const previewTokenRef = useRef(0)
  const onPreviewColorRef = useRef(onPreviewColor)

  useLayoutEffect(() => {
    onPreviewColorRef.current = onPreviewColor
  }, [onPreviewColor])

  useEffect(() => () => {
    onPreviewColorRef.current?.(undefined)
  }, [])

  const saveBorder = useCallback(async (next: BorderStyle) => {
    await onChange(next)
  }, [onChange])

  const {
    enabled,
    widthInput,
    color,
    error,
    widthInvalid,
    toggleEnabled,
    changeWidth,
    commitWidth,
    previewColor,
    commitColor,
  } = useBorder(border, saveBorder)

  function handleToggleEnabled(nextEnabled: boolean) {
    if (!nextEnabled) {
      previewTokenRef.current += 1
      onPreviewColorRef.current?.(undefined)
    }
    void toggleEnabled(nextEnabled)
  }

  function handlePreviewColor(hex: string) {
    previewTokenRef.current += 1
    previewColor(hex)
    const normalized = normalizeHexColor(hex)
    if (normalized) onPreviewColorRef.current?.(normalized)
  }

  async function handleCommitColor(hex: string) {
    const token = previewTokenRef.current + 1
    previewTokenRef.current = token
    try {
      await commitColor(hex)
    } finally {
      if (token === previewTokenRef.current) {
        onPreviewColorRef.current?.(undefined)
      }
    }
  }

  function commitWidthInput(input: HTMLInputElement) {
    const raw = input.validity.badInput ? "" : undefined
    void commitWidth(raw)
  }

  function handleWidthBlur(input: HTMLInputElement) {
    if (skipNextBlur.current) {
      skipNextBlur.current = false
      return
    }
    commitWidthInput(input)
  }

  function handleWidthKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if ((event.key !== "Enter") || event.nativeEvent.isComposing) return
    skipNextBlur.current = true
    const input = event.currentTarget
    commitWidthInput(input)
    input.blur()
  }

  const hasError = error !== undefined

  return (
    <section className="detail-group border-fields" aria-label="테두리">
      <div className="detail-group-header">
        <h3 className="detail-group-title">테두리</h3>
        <Checkbox
          aria-label="테두리 표시"
          isSelected={enabled}
          onChange={handleToggleEnabled}
        />
      </div>

      <div className="detail-two-col border-fields-row" data-disabled={(!enabled) || undefined}>
        <div className="detail-field-stack">
          <span className="detail-caption" aria-hidden="true">굵기</span>
          <TextField
            className="border-width-field"
            aria-label="테두리 굵기"
            value={widthInput}
            isDisabled={!enabled}
            isInvalid={widthInvalid}
            onChange={changeWidth}
          >
            <UnitField unit="px" variant="underline">
              <Input
                className="border-width-input"
                type="number"
                inputMode="numeric"
                min={minimumBorderWidth}
                max={maximumBorderWidth}
                step={1}
                aria-invalid={widthInvalid ? true : undefined}
                aria-describedby={hasError ? errorId : undefined}
                onBlur={({ currentTarget }) => handleWidthBlur(currentTarget)}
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
            value={color}
            presets={presets}
            isDisabled={!enabled}
            onChange={handlePreviewColor}
            onChangeEnd={(hex) => { void handleCommitColor(hex) }}
          />
        </div>
      </div>

      <FieldError id={errorId} message={error ?? ""} visible={hasError} />
    </section>
  )
}
