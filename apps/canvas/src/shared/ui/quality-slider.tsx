import { Label } from "react-aria-components/Label"
import { Slider, SliderThumb, SliderTrack } from "react-aria-components/Slider"

const maximumQuality = 100

type Props = {
  label: string
  value: number
  minValue: number
  onChange: (value: number) => void
  onChangeEnd?: (value: number) => void
}

export function QualitySlider({ label, value, minValue, onChange, onChangeEnd }: Props) {
  return (
    <Slider className="quality-slider" minValue={minValue} maxValue={maximumQuality} value={value}
      onChange={onChange} onChangeEnd={onChangeEnd}>
      <Label>{label}</Label>
      <span aria-hidden="true">{value}%</span>
      <SliderTrack className="quality-track">
        <SliderThumb className="quality-thumb" />
      </SliderTrack>
    </Slider>
  )
}
