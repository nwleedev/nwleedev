import { Switch as AriaSwitch, type SwitchProps } from "react-aria-components/Switch"
import type { ReactNode } from "react"

import "./switch.css"

type Props = Pick<SwitchProps, "isDisabled" | "isSelected" | "onChange"> & { children: ReactNode }

export function Switch({ children, isDisabled, isSelected, onChange }: Props) {
  return <AriaSwitch className="control-switch" isDisabled={isDisabled} isSelected={isSelected} onChange={onChange}>
    {children}
    <span className="control-switch-track" aria-hidden="true" />
  </AriaSwitch>
}
