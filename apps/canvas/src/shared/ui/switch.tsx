import { Switch as AriaSwitch, type SwitchProps as AriaSwitchProps } from "react-aria-components/Switch"
import type { ReactNode } from "react"

import "./switch.css"

type SwitchProps = Pick<AriaSwitchProps, "isDisabled" | "isSelected" | "onChange"> & { children: ReactNode }

export function Switch({ children, isDisabled, isSelected, onChange }: SwitchProps) {
  return <AriaSwitch className="control-switch" isDisabled={isDisabled} isSelected={isSelected} onChange={onChange}>
    {children}
    <span className="control-switch-track" aria-hidden="true" />
  </AriaSwitch>
}
