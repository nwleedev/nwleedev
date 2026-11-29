import { defaultOpacity, maximumImageOpacity, minimumImageOpacity, type Placement } from "@/entities/project"
import { NumberInput } from "@/shared/ui"

import { useNumericEdit } from "../model/use-numeric-edit"
import { useEditPlacement } from "../operations"

type ImageOpacityProps = { placement: Pick<Placement, "id" | "opacity"> }

export function ImageOpacity({ placement: { id, opacity } }: ImageOpacityProps) {
  const { updateOpacity } = useEditPlacement()
  const { value, failed, commit } = useNumericEdit(opacity ?? defaultOpacity, (next) => updateOpacity(id, next))

  return (
    <div className="editor-image-opacity">
      <NumberInput label="불투명도" unit="%" minValue={minimumImageOpacity}
        maxValue={maximumImageOpacity} step={1} value={value} onChange={(next) => {
          if (next !== value) void commit(next)
        }} />
      {failed && <p role="alert">불투명도를 저장하지 못했습니다. 값을 다시 입력해 주세요.</p>}
    </div>
  )
}
