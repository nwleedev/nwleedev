import { useLayoutEffect, useRef, type ReactNode } from "react"
import { Modal } from "react-aria-components/Modal"

import { observeSheetViewport } from "./sheet-viewport"
import "./viewport-sheet.css"

type ViewportSheetProps = { className: string; children: ReactNode }

export function ViewportSheet({ className, children }: ViewportSheetProps) {
  const sheet = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => observeSheetViewport(sheet.current), [])

  return <Modal ref={sheet} className={className} data-viewport-sheet="">{children}</Modal>
}
