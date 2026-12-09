import { Label } from "react-aria-components/Label"
import { RadioGroup, type RadioGroupProps } from "react-aria-components/RadioGroup"
import type { ReactNode } from "react"

import "./radio-choices.css"

type RadioChoicesProps = Pick<RadioGroupProps, "isDisabled" | "onChange" | "value"> & {
  children: ReactNode
  label: string
  layout?: "row" | "grid"
}

export function RadioChoices({ children, label, layout = "row", isDisabled, value, onChange }: RadioChoicesProps) {
  return <RadioGroup className="radio-choices" data-layout={layout} orientation="horizontal"
    isDisabled={isDisabled} value={value} onChange={onChange}>
    <Label>{label}</Label>
    <div className="radio-choices-options">{children}</div>
  </RadioGroup>
}
