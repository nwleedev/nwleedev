import { Bell, Check, CircleAlert, TriangleAlert, X, type LucideIcon } from "lucide-react"
import { Button } from "react-aria-components/Button"
import {
  createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject,
} from "react"

import { observeSize } from "@/shared/observe"

import { observeElementBounds } from "../input/track-bounds"
import "./toast.css"

export type ToastKind = "info" | "success" | "warning" | "error"
export type ToastPlacement = "canvas" | "viewport"

type ToastCommand = (message: string, kind?: ToastKind) => void

type ToastNotification = {
  id: number
  message: string
  kind: ToastKind
  expiresAt: number
}

type ToastStore = {
  showToast: ToastCommand
  dismissToast: (id: number) => void
  getSnapshot: () => ToastNotification | null
  subscribe: (listener: () => void) => () => void
}

export type ToastProviderProps = {
  children: ReactNode
  anchor?: RefObject<HTMLElement | null>
  mobile: boolean
  overlayOpen?: boolean
  placement?: ToastPlacement
}

type ToastViewportProps = {
  store: ToastStore
  anchor?: RefObject<HTMLElement | null>
  mobile: boolean
  overlayOpen: boolean
  placement: ToastPlacement
}

type ToastCardProps = {
  notification: ToastNotification
  anchor?: RefObject<HTMLElement | null>
  mobile: boolean
  placement: ToastPlacement
  closing: boolean
  onClose: () => void
}

type ToastDrag = {
  pointerId: number
  startX: number
  startY: number
  size: number
  distance: number
  accepted: boolean | null
  axis: "x" | "y"
}

const toastDuration = 4_000
const toastFadeDuration = 160
const toastTravelLimit = 0.8
const toastDismissThreshold = 0.5
const toastDragThreshold = 6
const toastIcons: Record<ToastKind, LucideIcon> = {
  info: Bell,
  success: Check,
  warning: TriangleAlert,
  error: CircleAlert,
}

const ToastContext = createContext<ToastCommand | null>(null)

function getToastTransitionDuration() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : toastFadeDuration
}

function createToastStore(): ToastStore {
  let notification: ToastNotification | null = null
  let nextId = 0
  const listeners = new Set<() => void>()

  function notify() {
    listeners.forEach((listener) => listener())
  }

  function showToast(message: string, kind: ToastKind = "info") {
    if (!message) return
    nextId += 1
    notification = {
      id: nextId,
      message,
      kind,
      expiresAt: Date.now() + toastDuration,
    }
    notify()
  }

  function dismissToast(id: number) {
    if (notification?.id !== id) return
    notification = null
    notify()
  }

  function getSnapshot() {
    return notification
  }

  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { showToast, dismissToast, getSnapshot, subscribe }
}

export function useToast() {
  const showToast = useContext(ToastContext)
  if (showToast === null) throw new Error("useToast must be used within ToastProvider")
  return showToast
}

export function ToastProvider({
  children,
  anchor,
  mobile,
  overlayOpen = false,
  placement = "viewport",
}: ToastProviderProps) {
  const [store] = useState(createToastStore)

  return (
    <ToastContext value={store.showToast}>
      {children}
      <ToastViewport
        store={store}
        anchor={anchor}
        mobile={mobile}
        overlayOpen={overlayOpen}
        placement={placement}
      />
    </ToastContext>
  )
}

function ToastViewport({ store, anchor, mobile, overlayOpen, placement }: ToastViewportProps) {
  const viewport = useRef<HTMLDivElement>(null)
  const notification = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  const [closingId, setClosingId] = useState<number | null>(null)
  const closing = notification !== null && closingId === notification.id

  useLayoutEffect(() => {
    if (mobile || placement !== "canvas") return
    const currentViewport = viewport.current
    const currentAnchor = anchor?.current
    if (!currentViewport || !currentAnchor) return
    const container: HTMLDivElement = currentViewport
    const anchorElement: HTMLElement = currentAnchor
    let latestBounds: DOMRect | undefined

    function applyPosition(bounds: DOMRect) {
      latestBounds = bounds
      container.style.setProperty("--shared-toast-anchor-bottom", `${bounds.bottom}px`)
      container.style.setProperty("--shared-toast-end", `${container.clientWidth - bounds.right}px`)
    }

    const boundsObservation = observeElementBounds(anchorElement, applyPosition)
    const containerObservation = observeSize(container, () => {
      if (latestBounds) applyPosition(latestBounds)
    })

    return () => {
      boundsObservation.unsubscribe()
      containerObservation.unsubscribe()
      container.style.removeProperty("--shared-toast-anchor-bottom")
      container.style.removeProperty("--shared-toast-end")
    }
  }, [anchor, mobile, placement])

  useEffect(() => {
    if (!notification) return
    const transitionDuration = getToastTransitionDuration()

    if (closing) {
      const dismissDelay = Math.min(transitionDuration, Math.max(0, notification.expiresAt - Date.now()))
      const timer = window.setTimeout(() => store.dismissToast(notification.id), dismissDelay)
      return () => window.clearTimeout(timer)
    }

    const fadeDelay = Math.max(0, notification.expiresAt - Date.now() - transitionDuration)
    const expiryDelay = Math.max(0, notification.expiresAt - Date.now())
    const fadeTimer = window.setTimeout(() => {
      if (Date.now() >= notification.expiresAt) {
        store.dismissToast(notification.id)
        return
      }
      setClosingId(notification.id)
    }, fadeDelay)
    const expiryTimer = window.setTimeout(() => store.dismissToast(notification.id), expiryDelay)

    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(expiryTimer)
    }
  }, [closing, notification, store])

  function closeCurrentToast() {
    if (!notification || closing) return
    setClosingId(notification.id)
  }

  return (
    <div
      ref={viewport}
      className="shared-toast-viewport"
      data-placement={placement}
      data-mobile={mobile}
      data-overlay-open={overlayOpen}
    >
      {notification && <ToastCard
        key={notification.id}
        notification={notification}
        anchor={anchor}
        mobile={mobile}
        placement={placement}
        closing={closing}
        onClose={closeCurrentToast}
      />}
    </div>
  )
}

function ToastCard({ notification, anchor, mobile, placement, closing, onClose }: ToastCardProps) {
  const card = useRef<HTMLDivElement>(null)
  const cardSize = useRef<{ width: number; height: number } | null>(null)
  const drag = useRef<ToastDrag | null>(null)
  const pendingDistance = useRef<number | null>(null)
  const animationFrame = useRef<number | null>(null)
  const blockedControls = useRef<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const element = card.current
    const subscription = element
      ? observeSize(element, (entry) => {
          const borderBox = entry.borderBoxSize?.[0]
          cardSize.current = borderBox
            ? { width: borderBox.inlineSize, height: borderBox.blockSize }
            : { width: entry.contentRect.width, height: entry.contentRect.height }
        }, "border-box")
      : null

    return () => {
      subscription?.unsubscribe()
      cardSize.current = null
      if (animationFrame.current !== null) window.cancelAnimationFrame(animationFrame.current)
      if (blockedControls.current) blockedControls.current.inert = false
    }
  }, [])

  function updateControlInteraction(distance: number) {
    const controls = distance > 0 ? (anchor?.current ?? null) : null
    if (blockedControls.current === controls) return
    if (blockedControls.current) blockedControls.current.inert = false
    blockedControls.current = null
    if (controls && !controls.inert) {
      controls.inert = true
      blockedControls.current = controls
    }
  }

  function paint(distance: number, size: number, axis: "x" | "y") {
    const element = card.current
    if (!element) return
    element.style.setProperty("--shared-toast-x", axis === "x" ? `${distance}px` : "0px")
    element.style.setProperty("--shared-toast-y", axis === "y" ? `${distance}px` : "0px")
    const opacity = Math.max(0.2, 1 - Math.abs(distance) / size)
    element.style.setProperty("--shared-toast-opacity", String(opacity))
    updateControlInteraction(distance)
  }

  function updatePointer(event: ReactPointerEvent<HTMLDivElement>, session: ToastDrag) {
    const deltaX = event.clientX - session.startX
    const deltaY = event.clientY - session.startY

    if (session.accepted === null) {
      if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < toastDragThreshold) return
      session.accepted = mobile ? Math.abs(deltaY) >= Math.abs(deltaX) : Math.abs(deltaX) >= Math.abs(deltaY)
      if (!session.accepted) return
      event.currentTarget.dataset.dragging = "true"
    }

    if (!session.accepted) return
    const delta = session.axis === "x" ? deltaX : deltaY
    const limit = session.size * toastTravelLimit
    session.distance = Math.min(limit, Math.max(-limit, delta))
    pendingDistance.current = session.distance

    if (animationFrame.current !== null) return
    animationFrame.current = window.requestAnimationFrame(() => {
      animationFrame.current = null
      const current = drag.current
      const distance = pendingDistance.current
      if (!current || distance === null) return
      paint(distance, current.size, current.axis)
    })
  }

  function finishPointer(event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    const session = drag.current
    if (!session || session.pointerId !== event.pointerId) return
    if (!cancelled) updatePointer(event, session)

    if (animationFrame.current !== null) {
      window.cancelAnimationFrame(animationFrame.current)
      animationFrame.current = null
    }

    const shouldClose = !cancelled && session.accepted === true
      && Math.abs(session.distance) >= session.size * toastDismissThreshold
    const element = card.current
    drag.current = null
    pendingDistance.current = null

    if (element) {
      const distance = shouldClose
        ? Math.sign(session.distance) * session.size * toastTravelLimit
        : 0
      paint(distance, session.size, session.axis)
      if (shouldClose) element.style.setProperty("--shared-toast-opacity", "0")
      delete element.dataset.dragging
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId)
    }

    if (shouldClose) onClose()
  }

  function beginPointer(event: ReactPointerEvent<HTMLDivElement>) {
    if (placement !== "canvas" || closing || !event.isPrimary || event.button !== 0) return
    if (event.target instanceof Element && event.target.closest("button")) return
    const width = cardSize.current?.width ?? event.currentTarget.offsetWidth
    const height = cardSize.current?.height ?? event.currentTarget.offsetHeight
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      size: mobile ? height : width,
      distance: 0,
      accepted: null,
      axis: mobile ? "y" : "x",
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const Icon = toastIcons[notification.kind]

  return (
    <div
      ref={card}
      className="shared-toast-card"
      role="region"
      aria-label="알림"
      data-kind={notification.kind}
      data-closing={closing || undefined}
      onPointerDown={beginPointer}
      onPointerMove={(event) => {
        const session = drag.current
        if (session) updatePointer(event, session)
      }}
      onPointerUp={(event) => finishPointer(event, false)}
      onPointerCancel={(event) => finishPointer(event, true)}
      onLostPointerCapture={(event) => finishPointer(event, true)}
    >
      <div className="shared-toast-message" role="status" aria-live="polite">
        <Icon aria-hidden="true" />
        <span>{notification.message}</span>
      </div>
      {placement === "canvas" && <Button className="shared-toast-close" type="button"
        aria-label="알림 닫기" isDisabled={closing} onPress={onClose}>
        <X aria-hidden="true" />
      </Button>}
    </div>
  )
}
