import { useRef, useState } from "react"

import { useReadRevision } from "@/features/edit-project"
import type { Region } from "@/features/export-image"

export function useExportSession(revision: number, flushMemos: () => Promise<void>) {
  const readSavedRevision = useReadRevision()
  const exportTrigger = useRef<HTMLButtonElement>(null)
  const [exportRevision, setExportRevision] = useState<number>()
  const exporting = exportRevision !== undefined && revision >= exportRevision
  const [openingExport, setOpeningExport] = useState(false)
  const [exportOpenFailed, setExportOpenFailed] = useState(false)
  const [scope, setScope] = useState<"all" | Region["kind"]>("all")
  const [region, setRegion] = useState<Region>()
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
      await flushMemos()
      setExportRevision(await readSavedRevision())
    } catch {
      setExportOpenFailed(true)
    } finally {
      setOpeningExport(false)
    }
  }

  function selectScope(next: "all" | Region["kind"]) {
    setRegion(undefined)
    setScope(next)
  }

  return {
    trigger: exportTrigger,
    active: exporting,
    pending: openingExport || (exportRevision !== undefined && !exporting),
    failed: exportOpenFailed,
    scope,
    region,
    setRegion,
    selectScope,
    close: closeExport,
    toggle: toggleExport,
  }
}
