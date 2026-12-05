import {
  useCallback, useRef, useState, useSyncExternalStore,
  type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode,
} from "react"
import { Dialog } from "react-aria-components/Dialog"
import { Modal, ModalOverlay } from "react-aria-components/Modal"

import { canStartSheetBodyGesture, observeSheetViewport, SheetHandle } from "@/shared/ui"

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

const offcanvas = {
  overlay: "image-export-overlay",
  modal: "image-export-modal",
  dialog: "image-export-dialog",
}
const bottomSheet = {
  overlay: "export-bottom-sheet-overlay",
  modal: "export-bottom-sheet-modal draggable-sheet",
  dialog: "export-bottom-sheet-dialog",
}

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
  const sheet = useRef<HTMLDivElement>(null)
  const bindPanel = useCallback((element: HTMLDivElement | null) => {
    sheet.current = element
    const viewport = observeSheetViewport(element)
    return () => {
      viewport?.unsubscribe()
      sheet.current = null
    }
  }, [])
  const [expanded, setExpanded] = useState(false)
  const availableWidth = useSyncExternalStore(observeAvailableWidth, () => desktop ? availablePanelWidth() : maximumPanelWidth)
  const [width, setWidth] = useState(defaultPanelWidth)
  const resize = useRef<Resize>(null)
  const bindSeparator = useCallback((element: HTMLDivElement | null) => {
    if (!element) resize.current = null
  }, [])
  const minimumWidth = Math.min(minimumPanelWidth, availableWidth)
  const visibleWidth = Math.min(width, availableWidth)
  const canResize = minimumWidth < availableWidth

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || event.nativeEvent.isComposing || !onDetailEscape) return
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    onDetailEscape()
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

  const style = desktop ? { "--export-panel-width": `${width}px` } as CSSProperties : undefined
  const layout = desktop ? offcanvas : bottomSheet

  return (
    <ModalOverlay ref={overlayRef} className={layout.overlay} isOpen={open}
      isKeyboardDismissDisabled={Boolean(onDetailEscape)} onOpenChange={onOpenChange}>
      <Modal ref={bindPanel} className={layout.modal} style={style}
        data-expanded={desktop ? undefined : expanded} data-viewport-sheet={desktop ? undefined : ""}>
        <Dialog className={layout.dialog} aria-labelledby={labelledBy}
          render={(props) => <section {...props} onKeyDownCapture={handleKeyDown} />}>
          {desktop ? (
            <div ref={bindSeparator} className="image-export-separator" role="separator" aria-orientation="vertical"
              aria-label="내보내기 패널 너비" aria-valuenow={Math.round(visibleWidth)} aria-valuemin={Math.round(minimumWidth)}
              aria-valuemax={Math.round(availableWidth)} aria-controls="image-export-content"
              aria-disabled={!canResize || undefined} tabIndex={canResize ? 0 : -1}
              onKeyDown={changeByKeyboard} onPointerDown={startResize} onPointerMove={moveResize}
              onPointerUp={(event) => finishResize(event, true)}
              onPointerCancel={(event) => finishResize(event, false)}
              onLostPointerCapture={(event) => finishResize(event, false)} />
          ) : (
            <SheetHandle sheet={sheet} expanded={expanded} onExpandedChange={setExpanded}
              expandLabel="내보내기 시트 전체 화면으로 펼치기" collapseLabel="내보내기 시트 접기"
              onDismiss={() => onOpenChange(false)}
              onBodyPointerDown={(event) => canStartSheetBodyGesture(event, expanded, ".image-export-scroll", ".export-preview")} />
          )}
          <ExportSheetExpansion value={!desktop && expanded}>{children}</ExportSheetExpansion>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
