import { Label } from "react-aria-components/Label"
import { Slider, SliderFill, SliderThumb, SliderTrack } from "react-aria-components/Slider"
import type { ReactNode } from "react"

const maximumPercent = 100
const formatPercent = (value: number) => `${value}%`

type PercentSliderProps = {
  label: string
  "aria-describedby"?: string
  isDisabled?: boolean
  hideLabel?: boolean
  hideValue?: boolean
  value: number
  minValue: number
  maxValue?: number
  formatValue?: (value: number) => string
  step?: number
  children?: ReactNode
  onChange: (value: number) => void
  onChangeEnd?: (value: number) => void
}

export function PercentSlider({ label, isDisabled, hideLabel, hideValue, value, minValue, maxValue = maximumPercent, step,
  formatValue = formatPercent, children, onChange, onChangeEnd, "aria-describedby": describedBy }: PercentSliderProps) {
  return (
    <Slider isDisabled={isDisabled} className="percent-slider" minValue={minValue} maxValue={maxValue} step={step} value={value}
      aria-label={hideLabel ? label : undefined}
      onChange={onChange} onChangeEnd={onChangeEnd}>
      {!hideLabel && <Label>{label}</Label>}
      {!hideValue && <span aria-hidden="true">{formatValue(value)}</span>}
      {children}
      <SliderTrack className="percent-track"
        render={(domProps) => <div {...domProps} role="group" aria-label={`${label} 트랙`} />}>
        <SliderFill className="percent-track-fill" aria-hidden="true" />
        <SliderThumb className="percent-thumb" aria-describedby={describedBy} />
      </SliderTrack>
    </Slider>
  )
}
