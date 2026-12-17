import type { PropsWithChildren } from "react"

import "./unit-field.css"

export type UnitFieldProps = PropsWithChildren<{
  unit?: string
  framed?: boolean
  variant?: "underline" | "framed"
}>

export function UnitField({ unit, framed, variant, children }: UnitFieldProps) {
  return (
    <div className="unit-field" role="group" data-framed={framed || undefined} data-variant={variant}>
      {children}
      {unit && <span aria-hidden="true">{unit}</span>}
    </div>
  )
}
