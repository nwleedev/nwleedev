import { FileTrigger } from "react-aria-components/FileTrigger"
import type { ReactNode } from "react"

import { IconButton } from "./icon-button"

type FilePickerProps = {
  accept: string[]
  children: ReactNode
  className?: string
  disabled?: boolean
  label: string
  multiple?: boolean
  onPick: (files: readonly File[]) => void
}

export function FilePicker({ accept, children, className, disabled, label, multiple = false, onPick }: FilePickerProps) {
  return <FileTrigger acceptedFileTypes={accept} onSelect={(files) => {
    if (files) onPick(Array.from(files))
  }} allowsMultiple={multiple}>
    <IconButton className={className} aria-label={label} isDisabled={disabled}>{children}</IconButton>
  </FileTrigger>
}
