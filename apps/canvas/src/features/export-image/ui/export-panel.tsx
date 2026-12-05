import {
  useCallback, useRef, useState, useSyncExternalStore,
  type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode,
} from "react"
import { Dialog } from "react-aria-components/Dialog"
import { Modal, ModalOverlay } from "react-aria-components/Modal"
import { SheetContent } from "react-aria-components/Sheet"

import { MobileSheet, observeSheetViewportRef } from "@/shared/ui"

import { resizePanelWidth } from "../model/panel-width"
import { ExportSheetExpansion } from "./export-sheet-expansion"
import { usePanelDismissal } from "./use-panel-dismissal"
import "./export-bottom-sheet.css"
import "./export-offcanvas.css"

const defaultPanelWidth = 400
const minimumPanelWidth = 320
const maximumPanelWidth = 700
const keyboardStep = 14
const resizeKeyDelta = { ArrowLeft: -keyboardStep, ArrowRight: keyboardStep } as const

const exportSnapPoints = ["var(--export-resting-height)"]

type ExportPanelProps = {
  desktop: boolean
  close: () => void
  labelledBy: string
  onDetailEscape?: () => void
  children: ReactNode
}

type Resize = { pointerId: number; clientX: number; width: number }

function availablePanelWidth() {
  const viewport = window.visualViewport
  const width = viewport && viewport.scale > 1 ? viewport.width : window.innerWidth
  return Math.min(maximumPanelWidth, width)
}

function observeAvailableWidth(change: () => void) {
  const viewport = window.visualViewport
  window.addEventListener("resize", change)
  viewport?.addEventListener("resize", change)
  return () => {
    window.removeEventListener("resize", change)
    viewport?.removeEventListener("resize", change)
  }
}

export function ExportPanel({ desktop, close, labelledBy, onDetailEscape, children }: ExportPanelProps) {
  const { open, overlayRef, onOpenChange } = usePanelDismissal(close)
  const detailEscape = useRef<globalThis.KeyboardEvent>(null)
  const availableWidth = useSyncExternalStore(observeAvailableWidth, () => desktop ? availablePanelWidth() : maximumPanelWidth)
  const [width, setWidth] = useState(defaultPanelWidth)
  const resize = useRef<Resize>(null)
  const bindSeparator = useCallback((element: HTMLDivElement | null) => {
    if (!element) resize.current = null
  }, [])
  const minimumWidth = Math.min(minimumPanelWidth, availableWidth)
  const visibleWidth = Math.min(width, availableWidth)
  const canResize = minimumWidth < availableWidth

  function trackEscape(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && !event.nativeEvent.isComposing) detailEscape.current = event.nativeEvent
  }

  function changeSheetOpen(next: boolean) {
    if (!next && onDetailEscape && detailEscape.current?.eventPhase === Event.BUBBLING_PHASE) {
      detailEscape.current = null
      onDetailEscape()
      return
    }
    onOpenChange(next)
  }

  function changeByKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (!canResize || event.target !== event.currentTarget) return
    const delta = resizeKeyDelta[event.key as keyof typeof resizeKeyDelta]
    if (delta === undefined) return
    setWidth((current) => resizePanelWidth(Math.min(current, availableWidth), delta, minimumWidth, availableWidth))
  }

  function startResize(event: PointerEvent<HTMLDivElement>) {
    if (!canResize || !event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    resize.current = { pointerId: event.pointerId, clientX: event.clientX, width }
  }

  function widthAt(origin: Resize, clientX: number) {
    if (!canResize || clientX === origin.clientX) return origin.width
    const horizontalDelta = clientX - origin.clientX
    const startWidth = Math.min(origin.width, availableWidth)
    return resizePanelWidth(startWidth, horizontalDelta, minimumWidth, availableWidth)
  }

  function moveResize(event: PointerEvent<HTMLDivElement>) {
    const origin = resize.current
    if (origin?.pointerId !== event.pointerId) return
    setWidth(widthAt(origin, event.clientX))
  }

  function finishResize(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const origin = resize.current
    if (origin?.pointerId !== event.pointerId) return
    resize.current = null
    setWidth(commit ? widthAt(origin, event.clientX) : origin.width)
  }

  if (!desktop) {
    return <MobileSheet className="export-bottom-sheet" snapPoints={exportSnapPoints}
      isOpen={open} onOpenChange={changeSheetOpen}>
      {({ isExpanded }) => (
        <SheetContent ref={overlayRef} className="export-bottom-sheet-dialog" aria-labelledby={labelledBy}
          render={(props) => <section {...props} onKeyDownCapture={onDetailEscape ? trackEscape : undefined} />}>
          <ExportSheetExpansion value={isExpanded}>{children}</ExportSheetExpansion>
        </SheetContent>
      )}
    </MobileSheet>
  }

  const style = { "--export-panel-width": `${width}px` } as CSSProperties
  return (
    <ModalOverlay ref={overlayRef} className="image-export-overlay" isOpen={open} onOpenChange={onOpenChange}>
      <Modal ref={observeSheetViewportRef} className="image-export-modal" style={style}>
        <Dialog className="image-export-dialog" aria-labelledby={labelledBy}>
          <div ref={bindSeparator} className="image-export-separator" role="separator" aria-orientation="vertical"
            aria-label="내보내기 패널 너비" aria-valuenow={Math.round(visibleWidth)} aria-valuemin={Math.round(minimumWidth)}
            aria-valuemax={Math.round(availableWidth)} aria-controls="image-export-content"
            aria-disabled={!canResize || undefined} tabIndex={canResize ? 0 : -1}
            onKeyDown={changeByKeyboard} onPointerDown={startResize} onPointerMove={moveResize}
            onPointerUp={(event) => finishResize(event, true)}
            onPointerCancel={(event) => finishResize(event, false)}
            onLostPointerCapture={(event) => finishResize(event, false)} />
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
