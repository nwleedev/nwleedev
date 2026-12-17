import { useId, useRef, useState, type FocusEvent, type KeyboardEvent } from "react"
import { Input } from "react-aria-components/Input"
import { TextField } from "react-aria-components/TextField"

import { maximumQuality, type Placement } from "@/entities/project"
import { FieldError, useImageQuality } from "@/features/edit-project"
import { ImageQualityPreview } from "@/features/export-image"
import { UnitField } from "@/shared/ui"

const minimumQuality = 0
const invalidQualityMessage = "0 이상 100 이하의 정수를 입력해 주세요."
const saveFailureMessage = "이미지 품질을 저장하지 못했습니다. 다시 입력해 주세요."

export type ImageQualityProps = {
  placement: Pick<Placement, "id" | "quality" | "width" | "height" | "crop">
  original: Blob
}

function parseQualityInput(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (trimmed.length === 0) return undefined
  const parsed = Number(trimmed)
  const inRange = (parsed >= minimumQuality) && (parsed <= maximumQuality)
  if (!Number.isInteger(parsed) || !inRange) return undefined
  return parsed
}

export function ImageQuality({ placement, original }: ImageQualityProps) {
  const [source] = useState(() => original)
  const [draft, setDraft] = useState<string>()
  const [invalidInput, setInvalidInput] = useState(false)
  const skipNextBlur = useRef(false)
  const { value, preview, failed, showQuality, saveQuality } = useImageQuality(placement)
  const errorId = useId()

  function handleChange(next: string) {
    setDraft(next)
    const parsed = parseQualityInput(next)
    if (parsed !== undefined) {
      setInvalidInput(false)
      showQuality(parsed)
      return
    }
    setInvalidInput(next.trim().length > 0)
  }

  function commitDraft(input: HTMLInputElement) {
    if ((draft === undefined) && !input.validity.badInput) return
    const raw = input.validity.badInput ? "" : (draft ?? input.value)
    const parsed = parseQualityInput(raw)
    setDraft(undefined)
    if (parsed === undefined) {
      setInvalidInput(true)
      showQuality(placement.quality)
      return
    }
    setInvalidInput(false)
    if ((parsed !== placement.quality) || failed) {
      void saveQuality(parsed)
    }
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    if (skipNextBlur.current) {
      skipNextBlur.current = false
      return
    }
    commitDraft(event.currentTarget)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if ((event.key !== "Enter") || event.nativeEvent.isComposing) return
    skipNextBlur.current = true
    commitDraft(event.currentTarget)
    event.currentTarget.blur()
  }

  const activeError = invalidInput
    ? invalidQualityMessage
    : (failed ? saveFailureMessage : undefined)

  return (
    <>
      <TextField
        className="detail-field-stack"
        aria-label="JPG 품질 (%)"
        value={draft ?? String(value)}
        isInvalid={Boolean(activeError)}
        onChange={handleChange}
      >
        <span className="detail-caption" aria-hidden="true">JPG 품질</span>
        <UnitField unit="%" variant="underline">
          <Input
            className="control-field"
            type="number"
            inputMode="numeric"
            min={minimumQuality}
            max={maximumQuality}
            step={1}
            aria-invalid={activeError ? true : undefined}
            aria-describedby={activeError ? errorId : undefined}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
          />
        </UnitField>
        {activeError !== undefined && (
          <FieldError id={errorId} message={activeError} visible />
        )}
      </TextField>
      <ImageQualityPreview
        original={source}
        width={placement.width}
        height={placement.height}
        quality={preview / maximumQuality}
        crop={placement.crop}
      />
    </>
  )
}
