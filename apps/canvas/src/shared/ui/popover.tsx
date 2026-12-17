import type { ReactNode, RefObject } from "react"
import { Dialog } from "react-aria-components/Dialog"
import { Popover as AriaPopover, type PopoverProps as AriaPopoverProps } from "react-aria-components/Popover"

import { observeSheetViewportRef } from "./sheet-viewport"

import "./popover.css"

export type PopoverProps = {
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
  triggerRef?: RefObject<Element | null>
  placement?: AriaPopoverProps["placement"]
  offset?: number
  "aria-label": string
  surface?: "dark" | "light"
  children: ReactNode
}

export function Popover({
  isOpen,
  onOpenChange,
  triggerRef,
  placement,
  offset,
  "aria-label": ariaLabel,
  surface = "dark",
  children,
}: PopoverProps) {
  return (
    <AriaPopover
      ref={observeSheetViewportRef}
      className="studio-popover"
      data-surface={surface}
      data-viewport-popover
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      triggerRef={triggerRef}
      placement={placement}
      offset={offset}
    >
      <Dialog className="studio-popover-dialog" aria-label={ariaLabel}>
        {children}
      </Dialog>
    </AriaPopover>
  )
}
