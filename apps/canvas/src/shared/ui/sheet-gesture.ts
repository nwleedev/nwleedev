import { useEffect, useEffectEvent, useRef, type RefObject } from "react"

type SheetGestureOptions = {
  sheet: RefObject<HTMLElement | null>
  expanded: boolean
  disabled: boolean
  onExpandedChange: (expanded: boolean) => void
  onDismiss: () => void
  onBodyPointerDown?: (event: PointerEvent) => boolean
}

type ActiveGesture = {
  pointerId: number
  origin: HTMLElement
  startX: number
  startY: number
  startHeight: number
  restingHeight: number
  offset: number
  moved: boolean
  frame?: number
}

const activationDistance = 7
const settleDistance = 32
const maximumDismissDistance = 64
const settleDuration = 180

function readRestingHeight(sheet: HTMLElement, expanded: boolean) {
  if (!expanded) return sheet.getBoundingClientRect().height

  const previous = sheet.getAttribute("data-expanded")
  sheet.dataset.sheetMeasuring = ""
  sheet.dataset.expanded = "false"
  const height = sheet.getBoundingClientRect().height
  if (previous === null) sheet.removeAttribute("data-expanded")
  else sheet.setAttribute("data-expanded", previous)
  sheet.removeAttribute("data-sheet-measuring")
  return height
}

function gestureKind(target: HTMLElement) {
  if (target.closest(".sheet-handle")) return "handle"
  if (target.closest(".sheet-handle-side")) return "side"
}

function dismissDistance(restingHeight: number) {
  return Math.min(maximumDismissDistance, restingHeight * 0.22)
}

export function useSheetGesture({ sheet, expanded, disabled, onExpandedChange, onDismiss, onBodyPointerDown }: SheetGestureOptions) {
  const gesture = useRef<ActiveGesture | null>(null)
  const dismissalTimer = useRef<number | undefined>(undefined)
  const dismissalRevision = useRef(0)

  const onPointerDown = useEffectEvent((event: PointerEvent) => {
    const element = sheet.current
    if (!element || disabled || element.hasAttribute("data-sheet-dismissing")) return
    if (!event.isPrimary || event.button !== 0 || gesture.current) return
    if (!(event.target instanceof HTMLElement)) return

    const kind = gestureKind(event.target)
    if (!kind && !onBodyPointerDown?.(event)) return

    const startHeight = element.getBoundingClientRect().height
    const active: ActiveGesture = {
      pointerId: event.pointerId,
      origin: event.target,
      startX: event.clientX,
      startY: event.clientY,
      startHeight,
      restingHeight: readRestingHeight(element, expanded),
      offset: 0,
      moved: false,
    }
    gesture.current = active
    active.origin.setPointerCapture(event.pointerId)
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
      element.setPointerCapture(event.pointerId)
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

    if (downward > 0) {
      const endingHeight = Math.max(0, active.startHeight - downward)
      const threshold = dismissDistance(active.restingHeight)
      const shouldDismiss = expanded
        ? endingHeight <= active.restingHeight - threshold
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

      const collapseThreshold = (active.startHeight + active.restingHeight) / 2
      const nextExpanded = expanded && endingHeight > collapseThreshold
      element.dataset.expanded = String(nextExpanded)
      element.removeAttribute("data-sheet-dragging")
      element.style.removeProperty("--sheet-drag-offset")
      onExpandedChange(nextExpanded)
      return
    }

    const nextExpanded = expanded || -downward >= settleDistance
    element.dataset.expanded = String(nextExpanded)
    element.removeAttribute("data-sheet-dragging")
    element.style.removeProperty("--sheet-drag-offset")
    onExpandedChange(nextExpanded)
  })

  const onPointerCancel = useEffectEvent((event: PointerEvent) => {
    const element = sheet.current
    const active = gesture.current
    if (!element || active?.pointerId !== event.pointerId) return
    gesture.current = null
    if (active.frame !== undefined) cancelAnimationFrame(active.frame)
    element.removeAttribute("data-sheet-dragging")
    element.style.removeProperty("--sheet-drag-offset")
  })

  const onLostPointerCapture = useEffectEvent((event: PointerEvent) => {
    const element = sheet.current
    const active = gesture.current
    if (!element || active?.pointerId !== event.pointerId) return
    if (element.hasPointerCapture(event.pointerId)) return
    gesture.current = null
    if (active.frame !== undefined) cancelAnimationFrame(active.frame)
    element.removeAttribute("data-sheet-dragging")
    element.style.removeProperty("--sheet-drag-offset")
  })

  useEffect(() => {
    const element = sheet.current
    if (!element) return
    element.addEventListener("pointerdown", onPointerDown)
    element.addEventListener("pointermove", onPointerMove)
    element.addEventListener("pointerup", onPointerEnd)
    element.addEventListener("pointercancel", onPointerCancel)
    element.addEventListener("lostpointercapture", onLostPointerCapture)

    return () => {
      element.removeEventListener("pointerdown", onPointerDown)
      element.removeEventListener("pointermove", onPointerMove)
      element.removeEventListener("pointerup", onPointerEnd)
      element.removeEventListener("pointercancel", onPointerCancel)
      element.removeEventListener("lostpointercapture", onLostPointerCapture)
      if (dismissalTimer.current !== undefined) window.clearTimeout(dismissalTimer.current)
      const active = gesture.current
      if (active?.frame !== undefined) cancelAnimationFrame(active.frame)
      gesture.current = null
      element.removeAttribute("data-sheet-dragging")
      element.removeAttribute("data-sheet-dismissing")
      element.removeAttribute("data-sheet-measuring")
      element.style.removeProperty("--sheet-drag-offset")
    }
  }, [sheet])
}
