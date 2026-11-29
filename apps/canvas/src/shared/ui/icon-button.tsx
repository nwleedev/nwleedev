import type { ReactNode, Ref } from "react"
import { Button, type ButtonProps } from "react-aria-components/Button"

type IconButtonProps = Pick<ButtonProps,
  "aria-controls" | "aria-expanded" | "autoFocus" | "className" | "hidden" | "isDisabled" | "isPending" | "onPress" | "slot" | "type"
> & {
  "aria-label": string
  children: ReactNode
  ref?: Ref<HTMLButtonElement>
}

export function IconButton({
  "aria-label": label, "aria-controls": controls, "aria-expanded": expanded,
  autoFocus, children, className, hidden, isDisabled, isPending, onPress, ref, slot, type = "button",
}: IconButtonProps) {
  return (
    <Button type={type} ref={ref} className={className} aria-label={label} aria-controls={controls} aria-expanded={expanded}
      autoFocus={autoFocus} hidden={hidden} isDisabled={isDisabled} isPending={isPending} onPress={onPress} slot={slot}>
      {children}
    </Button>
  )
}
