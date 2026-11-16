import { useRef, useState } from "react"
import type { Rect } from "@/entities/project"

export type ExportScope = "all" | "region"

export function useExportSession(revision: number, readReadyRevision: () => Promise<number>) {
  const exportTrigger = useRef<HTMLButtonElement>(null)
  const [exportRevision, setExportRevision] = useState<number>()
  const exporting = exportRevision !== undefined && revision >= exportRevision
  const [openingExport, setOpeningExport] = useState(false)
  const [exportOpenFailed, setExportOpenFailed] = useState(false)
  const [scope, setScope] = useState<ExportScope>("all")
  const [region, setRegion] = useState<Rect>()
  function closeExport() {
    setExportRevision(undefined)
    exportTrigger.current?.focus()
  }

  async function toggleExport() {
    if (exporting) {
      closeExport()
      return
    }
    setOpeningExport(true)
    setExportOpenFailed(false)
    try {
      setExportRevision(await readReadyRevision())
    } catch {
      setExportOpenFailed(true)
    } finally {
      setOpeningExport(false)
    }
  }

  return {
    trigger: exportTrigger,
    active: exporting,
    pending: openingExport || (exportRevision !== undefined && !exporting),
    failed: exportOpenFailed,
    scope,
    region,
    setRegion,
    selectScope: setScope,
    close: closeExport,
    toggle: toggleExport,
  }
}
