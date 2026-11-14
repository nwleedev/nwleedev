import { Label } from "react-aria-components/Label"
import { Slider, SliderThumb, SliderTrack } from "react-aria-components/Slider"

const maximumPercent = 100

type Props = {
  label: string
  hideLabel?: boolean
  hideValue?: boolean
  value: number
  minValue: number
  maxValue?: number
  formatValue?: (value: number) => string
  step?: number
  onChange: (value: number) => void
  onChangeEnd?: (value: number) => void
}

export function PercentSlider({ label, hideLabel, hideValue, value, minValue, maxValue = maximumPercent, step, formatValue = String, onChange, onChangeEnd }: Props) {
  return (
    <Slider className="percent-slider" minValue={minValue} maxValue={maxValue} step={step} value={value}
      aria-label={hideLabel ? label : undefined}
      onChange={onChange} onChangeEnd={onChangeEnd}>
      {!hideLabel && <Label>{label}</Label>}
      {!hideValue && <span aria-hidden="true">{formatValue(value)}%</span>}
      <SliderTrack className="percent-track">
        <SliderThumb className="percent-thumb" />
      </SliderTrack>
    </Slider>
  )
}
