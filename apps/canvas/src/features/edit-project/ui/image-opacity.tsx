import { useRef, useState } from "react"

import { defaultOpacity, maximumImageOpacity, minimumImageOpacity, type Placement } from "@/entities/project"
import { NumberInput } from "@/shared/ui"

import { useEditPlacement } from "../operations"

type ImageOpacityProps = { placement: Pick<Placement, "id" | "opacity"> }

export function ImageOpacity({ placement }: ImageOpacityProps) {
  const { updateOpacity } = useEditPlacement()
  const [draft, setDraft] = useState<number>()
  const [failed, setFailed] = useState(false)
  const latestChange = useRef<symbol | undefined>(undefined)
  const opacity = draft ?? placement.opacity ?? defaultOpacity

  function commit(value: number) {
    if (value === opacity) return
    const change = Symbol()
    latestChange.current = change
    setDraft(value)
    setFailed(false)
    void updateOpacity(placement.id, value).then(
      () => {
        if (latestChange.current === change) setDraft(undefined)
      },
      () => {
        if (latestChange.current !== change) return
        setDraft(undefined)
        setFailed(true)
      },
    )
  }

  return (
    <div className="editor-image-opacity">
      <NumberInput label="불투명도" unit="%" minValue={minimumImageOpacity}
        maxValue={maximumImageOpacity} step={1} value={opacity} onChange={commit} />
      {failed && <p role="alert">불투명도를 저장하지 못했습니다. 값을 다시 입력해 주세요.</p>}
    </div>
  )
}
