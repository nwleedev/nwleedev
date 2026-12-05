import type { RefObject } from "react"

import { useSheetGesture } from "./sheet-gesture"
import "./sheet-handle.css"

type SheetHandleProps = {
  sheet: RefObject<HTMLElement | null>
  expanded: boolean
  expandLabel: string
  collapseLabel: string
  onExpandedChange: (expanded: boolean) => void
  onDismiss: () => void
  disabled?: boolean
}

export function SheetHandle({ sheet, expanded, expandLabel, collapseLabel, onExpandedChange, onDismiss,
  disabled = false }: SheetHandleProps) {
  useSheetGesture({ sheet, disabled, onExpandedChange, onDismiss })

  return (
    <>
      <button type="button" className="sheet-handle" aria-expanded={expanded} aria-label={expanded ? collapseLabel : expandLabel}
        disabled={disabled} onClick={() => {
          const nextExpanded = !expanded
          if (sheet.current) sheet.current.dataset.expanded = String(nextExpanded)
          onExpandedChange(nextExpanded)
        }}>
        <span aria-hidden="true" />
      </button>
      <div className="sheet-handle-sides" aria-hidden="true">
        <span className="sheet-handle-side" />
        <span className="sheet-handle-side" />
      </div>
    </>
  )
}
