import { useContext, useLayoutEffect, type ReactNode } from "react"
import {
  Tooltip as AriaTooltip,
  TooltipContext,
  TooltipTrigger,
  TooltipTriggerStateContext,
} from "react-aria-components/Tooltip"

import { useMediaQuery } from "./use-media-query"

import "./tooltip.css"

const defaultOffset = 6
const defaultDelay = 350
const defaultCloseDelay = 150
const containerPadding = 12
const noHoverQuery = "(hover: none)"
const hiddenAncestorSelector = '[aria-hidden="true"], [inert]'

export type TooltipProps = {
  label: string
  shortcut?: string
  placement?: "top" | "bottom" | "left" | "right"
  offset?: number
  delay?: number
  closeDelay?: number
  isDisabled?: boolean
  shouldCloseOnPress?: boolean
  children: ReactNode
}

type TooltipOverlayProps = Pick<TooltipProps, "label" | "shortcut" | "placement" | "offset">

function isTriggerHidden(trigger: Element | null | undefined): boolean {
  if (!(trigger instanceof Element)) return false
  return trigger.closest(hiddenAncestorSelector) !== null
}

function TooltipOverlay({ label, shortcut, placement, offset }: TooltipOverlayProps) {
  const state = useContext(TooltipTriggerStateContext)
  const context = useContext(TooltipContext)
  const triggerElement = (context && ("triggerRef" in context)) ? context.triggerRef?.current : undefined
  const hiddenBehindOverlay = state?.isOpen ? isTriggerHidden(triggerElement) : false

  useLayoutEffect(() => {
    if (hiddenBehindOverlay) {
      state?.close(true)
    }
  }, [hiddenBehindOverlay, state])

  const closedImmediately = state ? ((!state.isOpen) && state.shouldSkipAnimation) : false
  if (closedImmediately || hiddenBehindOverlay) {
    return null
  }

  return (
    <AriaTooltip
      className="studio-tooltip"
      placement={placement}
      offset={offset}
      containerPadding={containerPadding}
      shouldFlip
    >
      <span className="studio-tooltip-label">{label}</span>
      {shortcut ? <kbd className="studio-tooltip-shortcut">{shortcut}</kbd> : null}
    </AriaTooltip>
  )
}

export function Tooltip({
  label,
  shortcut,
  placement = "top",
  offset = defaultOffset,
  delay = defaultDelay,
  closeDelay = defaultCloseDelay,
  isDisabled = false,
  shouldCloseOnPress = true,
  children,
}: TooltipProps) {
  const noHover = useMediaQuery(noHoverQuery)
  const disabled = isDisabled || noHover

  return (
    <TooltipTrigger
      delay={delay}
      closeDelay={closeDelay}
      isDisabled={disabled}
      shouldCloseOnPress={shouldCloseOnPress}
    >
      {children}
      <TooltipOverlay label={label} shortcut={shortcut} placement={placement} offset={offset} />
    </TooltipTrigger>
  )
}
