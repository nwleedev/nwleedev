import { useCallback, useRef } from "react"

import type { Subscription } from "@/shared/observe"

const codeField = ".memo-color-field input"
const closeButton = ".memo-color-heading button"

type ColorControl =
  | { kind: "code"; selection: Pick<HTMLInputElement, "selectionStart" | "selectionEnd" | "selectionDirection"> }
  | { kind: "swatch"; hex: string }

type FocusSnapshot = { inSheet: boolean; control: ColorControl | undefined }

function readFocusedControl(element: EventTarget | null): ColorControl | undefined {
  if (!(element instanceof HTMLElement)) return undefined
  if (element instanceof HTMLInputElement && element.matches(codeField)) {
    const { selectionStart, selectionEnd, selectionDirection } = element
    return { kind: "code", selection: { selectionStart, selectionEnd, selectionDirection } }
  }
  const hex = element.getAttribute("data-swatch")
  return hex ? { kind: "swatch", hex } : undefined
}

function focusControl(dialog: HTMLElement, control: ColorControl | undefined) {
  if (control?.kind === "code") {
    const input = dialog.querySelector<HTMLInputElement>(codeField)
    if (!input) return false
    const { selectionStart, selectionEnd, selectionDirection } = control.selection
    input.focus()
    input.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined)
    return true
  }
  if (control?.kind === "swatch") {
    const swatch = dialog.querySelector<HTMLElement>(`[data-swatch="${CSS.escape(control.hex)}"]`)
    if (!swatch) return false
    swatch.focus()
    return true
  }
  dialog.querySelector<HTMLElement>(closeButton)?.focus({ preventScroll: true })
  return true
}

function focusWhenReady(root: HTMLElement, focus: () => boolean): Subscription | undefined {
  function tryFocus() {
    return !root.closest("[inert]") && focus()
  }
  if (tryFocus()) return undefined

  let subscribed = true
  const observer = new MutationObserver(() => {
    if (subscribed && tryFocus()) unsubscribe()
  })

  function unsubscribe() {
    if (!subscribed) return
    subscribed = false
    observer.disconnect()
  }

  observer.observe(root, { childList: true, subtree: true })
  if (root.closest("[inert]")) {
    observer.observe(root.ownerDocument.body, { subtree: true, attributeFilter: ["inert"] })
  }
  return { unsubscribe }
}

export function restoreColorTrigger(trigger: HTMLButtonElement): Subscription | undefined {
  return focusWhenReady(trigger, () => {
    const { activeElement, body } = trigger.ownerDocument
    if (activeElement === body) trigger.focus({ preventScroll: true })
    return true
  })
}

export function useColorDialogFocus(inSheet: boolean) {
  const previous = useRef<FocusSnapshot | null>(null)
  const moved = useRef(false)
  const bind = useCallback((dialog: HTMLElement | null) => {
    if (!dialog) return
    const snapshot = previous.current
    previous.current = null
    const changedLayout = snapshot && snapshot.inSheet !== inSheet
    if (changedLayout) moved.current = true
    const control = changedLayout ? snapshot.control : undefined
    const focusSubscription = focusWhenReady(dialog, () => {
      const { activeElement } = dialog.ownerDocument
      if (activeElement !== dialog && dialog.contains(activeElement)) return true
      return focusControl(dialog, control)
    })
    return () => {
      focusSubscription?.unsubscribe()
      const active = dialog.ownerDocument.activeElement
      const control = dialog.contains(active) ? readFocusedControl(active) : undefined
      previous.current = { inSheet, control }
    }
  }, [inSheet])

  function clear() {
    previous.current = null
    moved.current = false
  }

  return { bind, clear, hasMoved: () => moved.current }
}
