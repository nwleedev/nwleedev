import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { NumberField, type NumberFieldProps } from "react-aria-components/NumberField"

import "./number-input.css"

type NumberInputProps = Pick<NumberFieldProps, "className" | "minValue" | "maxValue" | "step" | "value" | "onChange" | "isDisabled"> & {
  label: string
  unit?: string
}

export function NumberInput({ label, unit, className, minValue, maxValue, step, value, onChange, isDisabled }: NumberInputProps) {
  return (
    <NumberField className={className} minValue={minValue} maxValue={maxValue} step={step} value={value}
      onChange={onChange} isDisabled={isDisabled}>
      <Label>{label}{unit && <span className="number-input-unit-label"> ({unit})</span>}</Label>
      <div className="number-input-value">
        <Input className="control-field" />
        {unit && <span aria-hidden="true">{unit}</span>}
      </div>
    </NumberField>
  )
}
