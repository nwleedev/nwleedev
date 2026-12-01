import { useLayoutEffect, useRef, type ReactNode } from "react"
import { Modal } from "react-aria-components/Modal"

import { observeSheetViewport } from "./sheet-viewport"

type ViewportSheetProps = { className: string; children: ReactNode; anchored?: boolean }

export function ViewportSheet({ className, children, anchored = true }: ViewportSheetProps) {
  const sheet = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (anchored) return observeSheetViewport(sheet.current)
  }, [anchored])

  return <Modal ref={sheet} className={className} data-viewport-sheet={anchored ? "" : undefined}>
    {children}
  </Modal>
}
