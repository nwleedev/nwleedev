import { useCallback, useEffect, useRef, useState } from "react"

export function useExportSession(revision: number, readReadyRevision: () => Promise<number>) {
  const exportTrigger = useRef<HTMLButtonElement>(null)
  const [exportRevision, setExportRevision] = useState<number>()
  const exporting = (exportRevision !== undefined) && (revision >= exportRevision)
  const wasExporting = useRef(false)
  const openingRef = useRef(false)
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
    if (openingRef.current) return
    openingRef.current = true
    setOpeningExport(true)
    setExportOpenFailed(false)
    try {
      setExportRevision(await readReadyRevision())
    } catch {
      setExportOpenFailed(true)
    } finally {
      openingRef.current = false
      setOpeningExport(false)
    }
  }

  const waitingRevision = (exportRevision !== undefined) && !exporting

  return {
    trigger: exportTrigger,
    active: exporting,
    pending: openingExport || waitingRevision,
    failed: exportOpenFailed,
    close: closeExport,
    toggle: toggleExport,
  }
}
