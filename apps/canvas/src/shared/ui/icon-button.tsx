import type { ReactNode, Ref } from "react"
import { Button, type ButtonProps } from "react-aria-components/Button"

type IconButtonProps = Omit<ButtonProps, "aria-label" | "children"> & {
  "aria-label": string
  children: ReactNode
  ref?: Ref<HTMLButtonElement>
}

export function IconButton({ children, ...props }: IconButtonProps) {
  return <Button type="button" {...props}>{children}</Button>
}
