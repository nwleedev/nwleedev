import { useRef, useState } from "react"

import type { Region } from "./request"

export function useExportSession(revision: number, readReadyRevision: () => Promise<number>) {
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
      setExportRevision(await readReadyRevision())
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
