import { ChevronLeft, ChevronRight } from "lucide-react"
import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"
import { Button } from "react-aria-components/Button"

import { normalizeHexColor } from "@/shared/color"
import { ColorPicker, IconButton, Popover, Tooltip } from "@/shared/ui"

import { restoreColorTrigger, useColorDialogFocus } from "./use-color-dialog-focus"

import "./color-disclosure.css"

const desktopPopoverOffset = 8
const fallbackHex = "#000000"

export type ColorDisclosureLayout = {
  sheet: HTMLElement | null
  anchor: RefObject<HTMLElement | null>
}

export type ColorDisclosureSheetProviderProps = ColorDisclosureLayout & {
  children: ReactNode
}

export const ColorDisclosureLayoutContext = createContext<ColorDisclosureLayout | null>(null)

export function ColorDisclosureSheetProvider({
  anchor,
  sheet,
  children,
}: ColorDisclosureSheetProviderProps) {
  const layout = useMemo(() => ({ anchor, sheet }), [anchor, sheet])
  return (
    <ColorDisclosureLayoutContext value={layout}>
      {children}
    </ColorDisclosureLayoutContext>
  )
}

export function useColorDisclosureSheet() {
  return useContext(ColorDisclosureLayoutContext)
}

export type ColorDisclosureProps = {
  label: string
  value: string
  presets?: readonly string[]
  triggerVariant?: "borderless-hex" | "tray-swatch"
  isDisabled?: boolean
  onChange?: (hex: string) => void
  onChangeEnd?: (hex: string) => void
}

export function ColorDisclosure({
  label,
  value,
  presets,
  triggerVariant = "borderless-hex",
  isDisabled = false,
  onChange,
  onChangeEnd,
}: ColorDisclosureProps) {
  const layout = useColorDisclosureSheet()
  const sheet = layout?.sheet ?? null
  const inSheet = sheet !== null
  const dialogId = useId()
  const dialogFocus = useColorDialogFocus(inSheet)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const shouldRestoreFocus = useRef(false)
  const [open, setOpen] = useState(false)

  const isOpen = !isDisabled && open
  const displayHex = normalizeHexColor(value) ?? fallbackHex

  useLayoutEffect(() => {
    if (isOpen || !shouldRestoreFocus.current) return
    shouldRestoreFocus.current = false
    if (triggerRef.current) {
      return restoreColorTrigger(triggerRef.current)?.unsubscribe
    }
  }, [isOpen])

  function handleOpenChange(nextOpen: boolean) {
    if (isDisabled && nextOpen) return
    if (nextOpen) {
      dialogFocus.clear()
    } else {
      shouldRestoreFocus.current = inSheet || dialogFocus.hasMoved()
    }
    setOpen(nextOpen)
  }

  function handleSheetKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    handleOpenChange(false)
  }

  const trigger = (
    <Button
      ref={triggerRef}
      className="color-disclosure-trigger"
      data-variant={triggerVariant}
      data-open={isOpen ? "true" : undefined}
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-controls={isOpen ? dialogId : undefined}
      isDisabled={isDisabled}
      onPress={() => handleOpenChange(!isOpen)}
    >
      {triggerVariant === "tray-swatch" ? (
        <span
          className="color-disclosure-tray-swatch"
          style={{ backgroundColor: displayHex }}
          aria-hidden="true"
        />
      ) : (
        <>
          <span className="color-disclosure-main">
            <span
              className="color-disclosure-swatch"
              style={{ backgroundColor: displayHex }}
              aria-hidden="true"
            />
            <span className="color-disclosure-hex">{displayHex}</span>
          </span>
          <ChevronRight className="color-disclosure-chevron" aria-hidden="true" />
        </>
      )}
    </Button>
  )

  return (
    <>
      {triggerVariant === "tray-swatch" ? (
        <Tooltip label={label} placement="top" isDisabled={isDisabled || isOpen}>
          {trigger}
        </Tooltip>
      ) : trigger}

      {!inSheet && (
        <Popover
          isOpen={isOpen}
          onOpenChange={handleOpenChange}
          triggerRef={triggerRef}
          aria-label={label}
          surface="dark"
          offset={desktopPopoverOffset}
        >
          <div ref={dialogFocus.bind} id={dialogId} className="color-disclosure-popover-body">
            <ColorPicker
              value={displayHex}
              presets={presets}
              isDisabled={isDisabled}
              onChange={onChange}
              onChangeEnd={onChangeEnd}
            />
          </div>
        </Popover>
      )}

      {sheet && isOpen && createPortal(
        <section
          ref={dialogFocus.bind}
          id={dialogId}
          className="color-disclosure-subview"
          role="dialog"
          aria-label={label}
          onKeyDownCapture={handleSheetKeyDown}
        >
          <header className="color-disclosure-header">
            <IconButton
              className="color-disclosure-back"
              aria-label="뒤로"
              onPress={() => handleOpenChange(false)}
            >
              <ChevronLeft aria-hidden="true" />
            </IconButton>
            <h2 className="color-disclosure-title">{label}</h2>
          </header>
          <div className="color-disclosure-body">
            <ColorPicker
              value={displayHex}
              presets={presets}
              isDisabled={isDisabled}
              onChange={onChange}
              onChangeEnd={onChangeEnd}
            />
          </div>
        </section>,
        sheet,
      )}
    </>
  )
}
