import { Label } from "react-aria-components/Label"
import { TextField, type TextFieldProps } from "react-aria-components/TextField"
import type { ReactNode } from "react"

type LabeledTextFieldProps = Pick<TextFieldProps, "className" | "isReadOnly" | "onChange" | "value"> & {
  label: string
  children: ReactNode
}

export function LabeledTextField({ label, children, className, isReadOnly, onChange, value }: LabeledTextFieldProps) {
  return (
    <TextField className={className} isReadOnly={isReadOnly} onChange={onChange} value={value}>
      <Label>{label}</Label>
      {children}
    </TextField>
  )
}
