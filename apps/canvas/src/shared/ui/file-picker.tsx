import { FileTrigger } from "react-aria-components/FileTrigger"
import type { ReactNode } from "react"

import { IconButton } from "./icon-button"

type Props = {
  accept: string[]
  children: ReactNode
  className?: string
  disabled?: boolean
  label: string
  onPick: (file: File) => void
}

export function FilePicker({ accept, children, className, disabled, label, onPick }: Props) {
  return <FileTrigger acceptedFileTypes={accept} onSelect={(files) => {
    const file = files?.[0]
    if (file) onPick(file)
  }}>
    <IconButton className={className} aria-label={label} isDisabled={disabled}>{children}</IconButton>
  </FileTrigger>
}
