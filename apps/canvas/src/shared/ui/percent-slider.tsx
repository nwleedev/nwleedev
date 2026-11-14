import { Label } from "react-aria-components/Label"
import { Slider, SliderThumb, SliderTrack } from "react-aria-components/Slider"

const maximumPercent = 100

type Props = {
  label: string
  value: number
  minValue: number
  maxValue?: number
  step?: number
  onChange: (value: number) => void
  onChangeEnd?: (value: number) => void
}

export function PercentSlider({ label, value, minValue, maxValue = maximumPercent, step, onChange, onChangeEnd }: Props) {
  return (
    <Slider className="percent-slider" minValue={minValue} maxValue={maxValue} step={step} value={value}
      onChange={onChange} onChangeEnd={onChangeEnd}>
      <Label>{label}</Label>
      <span aria-hidden="true">{value}%</span>
      <SliderTrack className="percent-track">
        <SliderThumb className="percent-thumb" />
      </SliderTrack>
    </Slider>
  )
}
