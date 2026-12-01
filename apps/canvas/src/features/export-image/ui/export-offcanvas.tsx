import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { Dialog } from "react-aria-components/Dialog"
import { Modal, ModalOverlay } from "react-aria-components/Modal"

import { observeSheetViewport } from "@/shared/ui"

import { resizePanelWidth } from "../model/panel-width"
import { usePanelDismissal } from "./use-panel-dismissal"
import "./export-offcanvas.css"

const defaultPanelWidth = 400
const minimumPanelWidth = 320
const maximumPanelWidth = 700
const keyboardStep = 14
const resizeKeyDelta = { ArrowLeft: -keyboardStep, ArrowRight: keyboardStep } as const

type ExportOffcanvasProps = {
  close: () => void
  labelledBy: string
  children: ReactNode
}

type Resize = { pointerId: number; clientX: number; width: number }

function availablePanelWidth() {
  const viewport = window.visualViewport
  const width = viewport && viewport.scale > 1 ? viewport.width : window.innerWidth
  return Math.min(maximumPanelWidth, width)
}

export function ExportOffcanvas({ close, labelledBy, children }: ExportOffcanvasProps) {
  const { open, overlayRef, onOpenChange } = usePanelDismissal(close)
  const [availableWidth, setAvailableWidth] = useState(availablePanelWidth)
  const [width, setWidth] = useState(defaultPanelWidth)
  const resize = useRef<Resize>(null)
  const minimumWidth = Math.min(minimumPanelWidth, availableWidth)
  const visibleWidth = Math.min(width, availableWidth)
  const canResize = minimumWidth < availableWidth

  useEffect(() => {
    const viewport = window.visualViewport
    function measureViewport() {
      setAvailableWidth(availablePanelWidth())
    }

    function measureWindow() {
      measureViewport()
      const limit = Math.min(maximumPanelWidth, window.innerWidth)
      setWidth((current) => resizePanelWidth(current, 0, minimumPanelWidth, limit))
    }

    window.addEventListener("resize", measureWindow)
    viewport?.addEventListener("resize", measureViewport)
    return () => {
      window.removeEventListener("resize", measureWindow)
      viewport?.removeEventListener("resize", measureViewport)
    }
  }, [])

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

  function moveResize(event: PointerEvent<HTMLDivElement>) {
    const origin = resize.current
    if (!canResize || origin?.pointerId !== event.pointerId) return
    const horizontalDelta = event.clientX - origin.clientX
    const startWidth = Math.min(origin.width, availableWidth)
    setWidth(resizePanelWidth(startWidth, horizontalDelta, minimumWidth, availableWidth))
  }

  function finishResize(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const origin = resize.current
    if (origin?.pointerId !== event.pointerId) return
    resize.current = null
    if (!commit) {
      const limit = Math.min(maximumPanelWidth, window.innerWidth)
      setWidth(resizePanelWidth(origin.width, 0, minimumPanelWidth, limit))
    }
  }

  const style = { "--export-panel-width": `${width}px` } as CSSProperties

  return (
    <ModalOverlay ref={overlayRef} className="image-export-overlay" isOpen={open} onOpenChange={onOpenChange}>
      <Modal ref={observeSheetViewport} className="image-export-modal" style={style}>
        <Dialog className="image-export-dialog" aria-labelledby={labelledBy}>
          <div className="image-export-pane">
            <div className="image-export-separator" role="separator" aria-orientation="vertical"
              aria-label="내보내기 패널 너비" aria-valuenow={Math.round(visibleWidth)} aria-valuemin={Math.round(minimumWidth)}
              aria-valuemax={Math.round(availableWidth)} aria-controls="image-export-panel"
              aria-disabled={!canResize || undefined} tabIndex={canResize ? 0 : -1}
              onKeyDown={changeByKeyboard} onPointerDown={startResize} onPointerMove={moveResize}
              onPointerUp={(event) => finishResize(event, true)}
              onPointerCancel={(event) => finishResize(event, false)}
              onLostPointerCapture={(event) => finishResize(event, false)} />
            <div id="image-export-panel" className="image-export-panel">
              {children}
            </div>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
