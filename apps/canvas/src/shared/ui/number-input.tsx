import { Minus, Plus } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { NumberField, type NumberFieldProps } from "react-aria-components/NumberField"

import { UnitField } from "./unit-field"

import "./number-input.css"

export type NumberInputProps = Pick<NumberFieldProps, "className" | "minValue" | "maxValue" | "step" | "value" | "onChange" | "isDisabled" | "aria-describedby"> & {
  label: string
  unit?: string
  stepControls?: boolean
  variant?: "underline" | "framed"
}

export function NumberInput({ label, unit, stepControls, variant, className, minValue, maxValue, step, value, onChange, isDisabled,
  "aria-describedby": describedBy }: NumberInputProps) {
  return (
    <NumberField className={className} minValue={minValue} maxValue={maxValue} step={step} value={value}
      onChange={onChange} isDisabled={isDisabled} aria-describedby={describedBy}>
      <Label>{label}{unit && <span className="number-input-unit-label"> ({unit})</span>}</Label>
      <div className="number-input-value">
        {stepControls && <Button slot="decrement" aria-label={`${label} 줄이기`}><Minus aria-hidden="true" /></Button>}
        <UnitField unit={unit} framed={stepControls} variant={variant}>
          <Input className="control-field" />
        </UnitField>
        {stepControls && <Button slot="increment" aria-label={`${label} 늘리기`}><Plus aria-hidden="true" /></Button>}
      </div>
    </NumberField>
  )
}
