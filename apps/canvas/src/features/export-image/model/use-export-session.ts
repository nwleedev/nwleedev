import { useCallback, useEffect, useRef, useState } from "react"

export function useExportSession(revision: number, readReadyRevision: () => Promise<number>) {
  const exportTrigger = useRef<HTMLButtonElement>(null)
  const [exportRevision, setExportRevision] = useState<number>()
  const exporting = exportRevision !== undefined && revision >= exportRevision
  const wasExporting = useRef(false)
  const [openingExport, setOpeningExport] = useState(false)
  const [exportOpenFailed, setExportOpenFailed] = useState(false)

  useEffect(() => {
    if (exporting) {
      wasExporting.current = true
      return
    }
    if (!wasExporting.current) return
    wasExporting.current = false

    const frame = window.requestAnimationFrame(() => exportTrigger.current?.focus({ preventScroll: true }))
    return () => window.cancelAnimationFrame(frame)
  }, [exporting])

  const closeExport = useCallback(() => {
    setExportRevision(undefined)
  }, [])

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
    close: closeExport,
    toggle: toggleExport,
  }
}
