import { Check } from "lucide-react"
import type { ReactNode } from "react"
import { Checkbox as AriaCheckbox } from "react-aria-components/Checkbox"

import "./checkbox.css"

export type CheckboxProps = {
  label?: ReactNode
  "aria-label"?: string
  isSelected?: boolean
  defaultSelected?: boolean
  onChange?: (isSelected: boolean) => void
  isDisabled?: boolean
  placement?: "start" | "end"
  children?: ReactNode
}

export function Checkbox({
  label,
  "aria-label": ariaLabel,
  isSelected,
  defaultSelected,
  onChange,
  isDisabled,
  placement = "start",
  children,
}: CheckboxProps) {
  const content = label ?? children

  return (
    <AriaCheckbox
      className="studio-checkbox"
      data-placement={placement}
      aria-label={ariaLabel}
      isSelected={isSelected}
      defaultSelected={defaultSelected}
      onChange={onChange}
      isDisabled={isDisabled}
    >
      <span className="studio-checkbox-box" aria-hidden="true">
        <Check aria-hidden="true" />
      </span>
      {content != null && <span className="studio-checkbox-label">{content}</span>}
    </AriaCheckbox>
  )
}
