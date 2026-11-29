import { Label } from "react-aria-components/Label"
import { TextField, type TextFieldProps } from "react-aria-components/TextField"
import type { ReactNode } from "react"

type LabeledTextFieldProps = Omit<TextFieldProps, "children"> & { label: string; children: ReactNode }

export function LabeledTextField({ label, children, ...props }: LabeledTextFieldProps) {
  return <TextField {...props}>
    <Label>{label}</Label>
    {children}
  </TextField>
}
