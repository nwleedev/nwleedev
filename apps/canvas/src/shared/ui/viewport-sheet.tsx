import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react"
import { Modal } from "react-aria-components/Modal"

import { observeSheetViewport } from "./sheet-viewport"

type ViewportSheetProps = {
  className: string
  children: ReactNode
  anchored?: boolean
  expanded?: boolean
  sheetRef?: RefObject<HTMLDivElement | null>
}

export function ViewportSheet({ className, children, anchored = true, expanded = false, sheetRef }: ViewportSheetProps) {
  const internalSheet = useRef<HTMLDivElement>(null)
  const sheet = sheetRef ?? internalSheet
  useLayoutEffect(() => {
    if (anchored) return observeSheetViewport(sheet.current)?.unsubscribe
  }, [anchored, sheet])

  return <Modal ref={sheet} className={className} data-expanded={anchored ? expanded : undefined}
    data-viewport-sheet={anchored ? "" : undefined}>
    {children}
  </Modal>
}
