import { useState } from "react"
import { Button } from "react-aria-components/Button"
import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { Switch } from "react-aria-components/Switch"
import { TextField } from "react-aria-components/TextField"

import { resizePlacementAtWidth, type Asset, type Placement, type PlacementGeometry } from "@/entities/project"
import { PercentSlider } from "@/shared/ui"

const fullScale = 100
const minimumWidth = 1
const sliderHeadroom = 2
const ratioStep = 0.01
const dimensions = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 })

export function ImageSize({ original, placement, cropping, save }: {
  original: Asset
  placement: Placement
  cropping: boolean
  save: (id: string, change: PlacementGeometry) => Promise<boolean>
}) {
  const [inputReset, setInputReset] = useState(0)
  const [draft, setDraft] = useState<number>()
  const minimumRatio = (minimumWidth / original.originalWidth) * fullScale
  const minimum = Math.floor(minimumRatio / ratioStep) * ratioStep
  const percent = (placement.width / original.originalWidth) * fullScale

  function widthAtRatio(value: number) {
    return Math.max(minimumWidth, (value / fullScale) * original.originalWidth)
  }

  const size = draft === undefined ? placement : resizePlacementAtWidth(placement, widthAtRatio(draft))

  async function saveWidth(width: number) {
    if (width === placement.width) return true
    return save(placement.id, { kind: "size", ...resizePlacementAtWidth(placement, width) })
  }

  return <section className="editor-image-width" aria-label="이미지 크기">
    <Switch className="memo-visibility" isSelected={placement.keepRatio !== false}
      onChange={(keepRatio) => void save(placement.id, { kind: "ratio", keepRatio })}>
      비율 유지
      <span className="memo-visibility-track" aria-hidden="true" />
    </Switch>
    <PercentSlider isDisabled={cropping} label="배치 비율" value={Math.max(minimum, draft ?? percent)} minValue={minimum} maxValue={Math.max(fullScale * sliderHeadroom, Math.ceil(percent / fullScale) * fullScale + fullScale)}
      step={ratioStep} formatValue={dimensions.format}
      onChange={setDraft} onChangeEnd={(value) => {
        void saveWidth(widthAtRatio(value)).finally(() => setDraft(undefined))
      }} />
    <div className="editor-image-dimensions">
      <span>현재 {dimensions.format(size.width)} × {dimensions.format(size.height)} px</span>
      <span>원본 {dimensions.format(original.originalWidth)} × {dimensions.format(original.originalHeight)} px</span>
    </div>
    <TextField isDisabled={cropping} key={`${placement.width}:${inputReset}`} defaultValue={String(placement.width)}>
      <Label>이미지 너비 (px)</Label>
      <Input className="control-field" type="number" min={minimumWidth} step="any"
        onBlur={({ currentTarget }) => {
          const width = currentTarget.valueAsNumber
          if (!currentTarget.validity.valid || !Number.isFinite(width)) {
            currentTarget.value = String(placement.width)
            return
          }
          const input = currentTarget
          const submittedValue = input.value
          void saveWidth(width).then((saved) => {
            if (!saved && input.value === submittedValue && input.ownerDocument.activeElement !== input) {
              setInputReset((previous) => previous + 1)
            }
          })
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur()
        }} />
    </TextField>
    <Button type="button" className="control-button" isDisabled={cropping || (!placement.crop && placement.width === original.originalWidth && placement.height === original.originalHeight)}
      onPress={() => void save(placement.id, { kind: "restore", size: { width: original.originalWidth, height: original.originalHeight } })}>원본 크기로 복원</Button>
  </section>
}
