import { Label } from "react-aria-components/Label"
import { TextField, type TextFieldProps } from "react-aria-components/TextField"
import type { ReactNode } from "react"

type Props = Omit<TextFieldProps, "children"> & { label: string; children: ReactNode }

export function LabeledTextField({ label, children, ...props }: Props) {
  return <TextField {...props}>
    <Label>{label}</Label>
    {children}
  </TextField>
}
