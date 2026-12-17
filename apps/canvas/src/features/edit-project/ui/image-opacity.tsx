import { useId, useRef, useState, type KeyboardEvent } from "react"
import { Input } from "react-aria-components/Input"
import { TextField } from "react-aria-components/TextField"

import { defaultOpacity, maximumImageOpacity, minimumImageOpacity, type Placement } from "@/entities/project"
import { UnitField } from "@/shared/ui"

import { useNumericEdit } from "../model/use-numeric-edit"
import { useEditPlacement } from "../operations"
import { FieldError } from "./field-error"

const invalidOpacityMessage = "0~100 사이의 정수를 입력해 주세요."
const opacitySaveFailureMessage = "불투명도 저장 실패. 값을 다시 입력해 주세요."

export type ImageOpacityProps = { placement: Pick<Placement, "id" | "opacity"> }

function parseOpacity(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (trimmed.length === 0) return undefined
  const parsed = Number(trimmed)
  const inRange = (parsed >= minimumImageOpacity) && (parsed <= maximumImageOpacity)
  if ((!Number.isInteger(parsed)) || (!inRange)) return undefined
  return parsed
}

export function ImageOpacity({ placement: { id, opacity } }: ImageOpacityProps) {
  const { updateOpacity } = useEditPlacement()
  const { value, failed, change, commit } = useNumericEdit(
    opacity ?? defaultOpacity,
    (next) => updateOpacity(id, next),
  )
  const [previousId, setPreviousId] = useState(id)
  const [draft, setDraft] = useState<string | undefined>(undefined)
  const [invalid, setInvalid] = useState(false)
  const skipNextBlur = useRef(false)
  const errorId = useId()

  if (previousId !== id) {
    setPreviousId(id)
    setDraft(undefined)
    setInvalid(false)
  }

  function handleChange(raw: string) {
    setDraft(raw)
    if (invalid) setInvalid(false)
  }

  function commitInput(input: HTMLInputElement) {
    if ((draft === undefined) && (!input.validity.badInput)) return
    const raw = input.validity.badInput ? "" : (draft ?? input.value)
    const parsed = parseOpacity(raw)
    if (parsed === undefined) {
      setInvalid(true)
      setDraft(undefined)
      return
    }
    setInvalid(false)
    if (parsed === value) {
      if (failed) change(parsed)
      setDraft(undefined)
      return
    }
    void commit(parsed)
    setDraft(undefined)
  }

  function handleBlur(input: HTMLInputElement) {
    if (skipNextBlur.current) {
      skipNextBlur.current = false
      return
    }
    commitInput(input)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if ((event.key !== "Enter") || event.nativeEvent.isComposing) return
    skipNextBlur.current = true
    const input = event.currentTarget
    commitInput(input)
    input.blur()
  }

  const hasError = invalid || failed
  const descriptionId = hasError ? errorId : undefined
  const errorMessage = invalid ? invalidOpacityMessage : opacitySaveFailureMessage

  return (
    <div className="detail-field-stack">
      <TextField
        className="detail-field-stack"
        aria-label="불투명도 (%)"
        value={draft ?? String(value)}
        isInvalid={hasError}
        onChange={handleChange}
      >
        <span className="detail-caption" aria-hidden="true">불투명도</span>
        <UnitField unit="%" variant="underline">
          <Input
            className="control-field"
            type="number"
            inputMode="numeric"
            min={minimumImageOpacity}
            max={maximumImageOpacity}
            step={1}
            aria-invalid={hasError ? true : undefined}
            aria-describedby={descriptionId}
            onBlur={({ currentTarget }) => handleBlur(currentTarget)}
            onKeyDown={handleKeyDown}
          />
        </UnitField>
      </TextField>
      <FieldError id={errorId} message={errorMessage} visible={hasError} />
    </div>
  )
}
