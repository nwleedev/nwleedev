import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { Dialog } from "react-aria-components/Dialog"
import { Modal, ModalOverlay } from "react-aria-components/Modal"

import { resizePanelWidth } from "../model/panel-width"
import "./export-offcanvas.css"

const defaultPanelWidth = 400
const minimumPanelWidth = 320
const minimumCanvasWidth = 320
const keyboardStep = 24
const resizeKeyDelta = { ArrowLeft: -keyboardStep, ArrowRight: keyboardStep } as const

type ExportOffcanvasProps = {
  close: () => void
  labelledBy: string
  children: ReactNode
}

type Resize = { pointerId: number; clientX: number; width: number }

function availablePanelWidth() {
  return Math.max(0, window.innerWidth - minimumCanvasWidth)
}

export function ExportOffcanvas({ close, labelledBy, children }: ExportOffcanvasProps) {
  const [isOpen, setIsOpen] = useState(true)
  const [availableWidth, setAvailableWidth] = useState(availablePanelWidth)
  const [width, setWidth] = useState(() => resizePanelWidth(defaultPanelWidth, 0, minimumPanelWidth, availablePanelWidth()))
  const resize = useRef<Resize>(null)
  const closeRequested = useRef(false)
  const minimumWidth = Math.min(minimumPanelWidth, availableWidth)

  function requestClose() {
    closeRequested.current = true
    setIsOpen(false)
  }

  const connectOverlay = useCallback((element: HTMLDivElement | null) => {
    if (element || !closeRequested.current) return
    closeRequested.current = false
    close()
  }, [close])

  useEffect(() => {
    function measure() {
      const available = availablePanelWidth()
      setAvailableWidth(available)
      setWidth((current) => resizePanelWidth(current, 0, minimumPanelWidth, available))
    }

    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])

  function changeByKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const delta = resizeKeyDelta[event.key as keyof typeof resizeKeyDelta]
    if (delta === undefined) return
    event.preventDefault()
    setWidth((current) => resizePanelWidth(current, delta, minimumWidth, availableWidth))
  }

  function startResize(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    resize.current = { pointerId: event.pointerId, clientX: event.clientX, width }
  }

  function moveResize(event: PointerEvent<HTMLDivElement>) {
    const origin = resize.current
    if (origin?.pointerId !== event.pointerId) return
    const horizontalDelta = event.clientX - origin.clientX
    setWidth(resizePanelWidth(origin.width, horizontalDelta, minimumWidth, availableWidth))
  }

  function finishResize(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const origin = resize.current
    if (origin?.pointerId !== event.pointerId) return
    resize.current = null
    if (!commit) {
      const available = availablePanelWidth()
      setAvailableWidth(available)
      setWidth(resizePanelWidth(origin.width, 0, minimumPanelWidth, available))
    }
  }

  const style = { "--export-panel-width": `${width}px` } as CSSProperties

  return (
    <ModalOverlay ref={connectOverlay} className="image-export-overlay" isOpen={isOpen} onOpenChange={(nextOpen) => {
      if (!nextOpen) requestClose()
    }}>
      <Modal className="image-export-modal" style={style}>
        <Dialog className="image-export-dialog" aria-labelledby={labelledBy}>
          <div className="image-export-pane">
            <div className="image-export-separator" role="separator" aria-orientation="vertical"
              aria-label="내보내기 패널 너비" aria-valuenow={Math.round(width)} aria-valuemin={minimumWidth}
              aria-valuemax={availableWidth} aria-controls="image-export-panel" tabIndex={0}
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
