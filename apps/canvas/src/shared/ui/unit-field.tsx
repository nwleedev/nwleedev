import type { PropsWithChildren } from "react"

import "./unit-field.css"

type UnitFieldProps = PropsWithChildren<{ unit?: string; framed?: boolean }>

export function UnitField({ unit, framed, children }: UnitFieldProps) {
  return (
    <div className="unit-field" data-framed={framed || undefined}>
      {children}
      {unit && <span aria-hidden="true">{unit}</span>}
    </div>
  )
}
