import { Label } from "react-aria-components/Label"
import { Slider, SliderThumb, SliderTrack } from "react-aria-components/Slider"
import type { ReactNode } from "react"

const maximumPercent = 100
const formatPercent = (value: number) => `${value}%`

type PercentSliderProps = {
  label: string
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

export function PercentSlider({ label, isDisabled, hideLabel, hideValue, value, minValue, maxValue = maximumPercent, step, formatValue = formatPercent, children, onChange, onChangeEnd }: PercentSliderProps) {
  const range = maxValue - minValue
  const progress = range > 0 ? (value - minValue) / range : 1
  const fill = Math.min(1, Math.max(0, progress)) * maximumPercent
  return (
    <Slider isDisabled={isDisabled} className="percent-slider" minValue={minValue} maxValue={maxValue} step={step} value={value}
      aria-label={hideLabel ? label : undefined}
      onChange={onChange} onChangeEnd={onChangeEnd}>
      {!hideLabel && <Label>{label}</Label>}
      {!hideValue && <span aria-hidden="true">{formatValue(value)}</span>}
      {children}
      <SliderTrack className="percent-track">
        <span className="percent-track-fill" aria-hidden="true" style={{ inlineSize: `${fill}%` }} />
        <SliderThumb className="percent-thumb" />
      </SliderTrack>
    </Slider>
  )
}
