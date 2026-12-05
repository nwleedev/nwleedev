import { useEffect, useEffectEvent, useRef, type RefObject } from "react"

type SheetGestureOptions = {
  sheet: RefObject<HTMLElement | null>
  disabled: boolean
  onExpandedChange: (expanded: boolean) => void
  onDismiss: () => void
  onBodyPointerDown?: (event: PointerEvent) => boolean
}

type ActiveGesture = {
  pointerId: number
  pointerType: string
  startX: number
  startY: number
  startHeight: number
  offset: number
  moved: boolean
  frame?: number
}

const activationDistance = 7
const settleDistance = 32
const maximumDismissDistance = 64
const settleDuration = 180

function readRestingHeight(sheet: HTMLElement) {
  const handle = sheet.querySelector(".sheet-handle")
  if (!handle) return 0
  const height = Number.parseFloat(getComputedStyle(handle, "::before").blockSize)
  return Number.isFinite(height) ? height : 0
}

function gestureKind(target: Element) {
  if (target.closest(".sheet-handle")) return "handle"
  if (target.closest(".sheet-handle-side")) return "side"
}

function isEditableInput(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement) return !target.disabled && !target.readOnly
  if (!(target instanceof HTMLInputElement) || target.disabled || target.readOnly) return false

  return !["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]
    .includes(target.type)
}

function dismissDistance(restingHeight: number) {
  return Math.min(maximumDismissDistance, restingHeight * 0.22)
}

export function useSheetGesture({ sheet, disabled, onExpandedChange, onDismiss, onBodyPointerDown }: SheetGestureOptions) {
  const gesture = useRef<ActiveGesture | null>(null)
  const dismissalTimer = useRef<number | undefined>(undefined)
  const dismissalRevision = useRef(0)

  const clearGesture = (element: HTMLElement, active: ActiveGesture, releaseCapture = false) => {
    if (gesture.current !== active) return
    gesture.current = null
    if (active.frame !== undefined) cancelAnimationFrame(active.frame)
    if (releaseCapture && element.hasPointerCapture(active.pointerId)) element.releasePointerCapture(active.pointerId)
    element.removeAttribute("data-sheet-dragging")
    element.style.removeProperty("--sheet-drag-offset")
  }

  const onPointerDown = useEffectEvent((event: PointerEvent) => {
    const element = sheet.current
    if (!element || !event.composedPath().includes(element) || disabled || element.hasAttribute("data-sheet-dismissing")) return
    if (!event.isPrimary || event.button !== 0 || gesture.current) return
    if (!(event.target instanceof Element)) return

    const kind = gestureKind(event.target)
    if (!kind) {
      if (onBodyPointerDown) {
        if (!onBodyPointerDown(event)) return
      } else if (event.pointerType !== "touch" || element.dataset.expanded === "true") {
        return
      }
    }

    const startHeight = element.getBoundingClientRect().height
    const active: ActiveGesture = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      startHeight,
      offset: 0,
      moved: false,
    }
    gesture.current = active
  })

  const onAdditionalPointerDown = useEffectEvent((event: PointerEvent) => {
    const element = sheet.current
    const active = gesture.current
    if (!element || active?.pointerType !== "touch" || event.pointerType !== "touch" || active.pointerId === event.pointerId) return
    clearGesture(element, active, true)
  })

  const onPointerMove = useEffectEvent((event: PointerEvent) => {
    const element = sheet.current
    const active = gesture.current
    if (!element || active?.pointerId !== event.pointerId) return

    const horizontal = event.clientX - active.startX
    const vertical = active.startY - event.clientY
    if (!active.moved) {
      if (Math.abs(vertical) < activationDistance || Math.abs(vertical) <= Math.abs(horizontal)) return
      active.moved = true
      element.dataset.sheetDragging = ""
      try {
        element.setPointerCapture(event.pointerId)
      } catch {
        clearGesture(element, active)
        return
      }
    }

    active.offset = vertical
    if (active.frame !== undefined) return
    active.frame = requestAnimationFrame(() => {
      active.frame = undefined
      if (gesture.current !== active) return
      element.style.setProperty("--sheet-drag-offset", `${active.offset}px`)
    })
  })

  const onPointerEnd = useEffectEvent((event: PointerEvent) => {
    const element = sheet.current
    const active = gesture.current
    if (!element || active?.pointerId !== event.pointerId) return

    gesture.current = null
    if (active.frame !== undefined) cancelAnimationFrame(active.frame)
    if (event.type !== "pointerup" || !active.moved) {
      element.removeAttribute("data-sheet-dragging")
      element.style.removeProperty("--sheet-drag-offset")
      return
    }

    const downward = event.clientY - active.startY
    if (Math.abs(downward) < settleDistance) {
      element.removeAttribute("data-sheet-dragging")
      element.style.removeProperty("--sheet-drag-offset")
      return
    }

    const isExpanded = element.dataset.expanded === "true"
    if (downward > 0) {
      const endingHeight = Math.max(0, active.startHeight - downward)
      const restingHeight = isExpanded ? readRestingHeight(element) : active.startHeight
      const threshold = dismissDistance(restingHeight)
      const shouldDismiss = isExpanded
        ? endingHeight <= restingHeight - threshold
        : downward >= threshold
      if (shouldDismiss) {
        element.dataset.sheetDismissing = ""
        element.style.setProperty("--sheet-drag-offset", `${-active.startHeight}px`)
        element.removeAttribute("data-sheet-dragging")

        dismissalRevision.current += 1
        const revision = dismissalRevision.current
        const finishDismissal = () => {
          if (dismissalRevision.current !== revision) return
          dismissalTimer.current = undefined
          onDismiss()
        }
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) finishDismissal()
        else dismissalTimer.current = window.setTimeout(finishDismissal, settleDuration)
        return
      }
    }

    const nextExpanded = downward < 0
    if (nextExpanded !== isExpanded) {
      element.dataset.expanded = String(nextExpanded)
      onExpandedChange(nextExpanded)
    }
    element.removeAttribute("data-sheet-dragging")
    element.style.removeProperty("--sheet-drag-offset")
  })

  const onFocusIn = useEffectEvent((event: FocusEvent) => {
    const element = sheet.current
    if (!element || !event.composedPath().includes(element) || disabled || onBodyPointerDown || element.hasAttribute("data-sheet-dismissing")) return
    if (!isEditableInput(event.target) || element.dataset.expanded === "true") return

    element.dataset.expanded = "true"
    onExpandedChange(true)
  })

  const onPointerCancel = useEffectEvent((event: PointerEvent) => {
    const element = sheet.current
    const active = gesture.current
    if (!element || active?.pointerId !== event.pointerId) return
    clearGesture(element, active)
  })

  const onLostPointerCapture = useEffectEvent((event: PointerEvent) => {
    const element = sheet.current
    const active = gesture.current
    if (!element || active?.pointerId !== event.pointerId) return
    if (element.hasPointerCapture(event.pointerId)) return
    clearGesture(element, active)
  })

  useEffect(() => {
    const element = sheet.current
    if (!element) return
    element.addEventListener("lostpointercapture", onLostPointerCapture, true)
    window.addEventListener("pointerdown", onAdditionalPointerDown, true)
    window.addEventListener("pointerdown", onPointerDown, true)
    window.addEventListener("focusin", onFocusIn, true)
    window.addEventListener("pointermove", onPointerMove, true)
    window.addEventListener("pointerup", onPointerEnd, true)
    window.addEventListener("pointercancel", onPointerCancel, true)

    return () => {
      element.removeEventListener("lostpointercapture", onLostPointerCapture, true)
      window.removeEventListener("pointerdown", onAdditionalPointerDown, true)
      window.removeEventListener("pointerdown", onPointerDown, true)
      window.removeEventListener("focusin", onFocusIn, true)
      window.removeEventListener("pointermove", onPointerMove, true)
      window.removeEventListener("pointerup", onPointerEnd, true)
      window.removeEventListener("pointercancel", onPointerCancel, true)
      if (dismissalTimer.current !== undefined) window.clearTimeout(dismissalTimer.current)
      const active = gesture.current
      if (active) clearGesture(element, active, true)
      else {
        element.removeAttribute("data-sheet-dragging")
        element.style.removeProperty("--sheet-drag-offset")
      }
      element.removeAttribute("data-sheet-dismissing")
    }
  }, [sheet])
}
