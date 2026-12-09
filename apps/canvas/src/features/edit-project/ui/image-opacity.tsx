import { useId } from "react"
import { defaultOpacity, maximumImageOpacity, minimumImageOpacity, type Placement } from "@/entities/project"
import { NumberInput, PercentSlider } from "@/shared/ui"

import { useNumericEdit } from "../model/use-numeric-edit"
import { useEditPlacement } from "../operations"
import { FieldError } from "./field-error"

type ImageOpacityProps = { placement: Pick<Placement, "id" | "opacity"> }

export function ImageOpacity({ placement: { id, opacity } }: ImageOpacityProps) {
  const { updateOpacity } = useEditPlacement()
  const { value, failed, change, commit } = useNumericEdit(opacity ?? defaultOpacity, (next) => updateOpacity(id, next))
  const errorId = useId()
  const descriptionId = failed ? errorId : undefined

  return (
    <div className="editor-image-opacity">
      <NumberInput label="불투명도" unit="%" aria-describedby={descriptionId} minValue={minimumImageOpacity}
        maxValue={maximumImageOpacity} step={1} value={value} onChange={(next) => {
          if (next !== value) void commit(next)
        }} />
      <PercentSlider label="불투명도 조절" aria-describedby={descriptionId} hideLabel hideValue minValue={minimumImageOpacity} maxValue={maximumImageOpacity}
        step={1} value={value} onChange={change} onChangeEnd={(next) => void commit(next)} />
      <FieldError id={errorId} message="불투명도 저장 실패. 값을 다시 입력해 주세요." visible={failed} />
    </div>
  )
}
