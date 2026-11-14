import { useEffect, useState } from "react"

import { maximumExportBytes } from "@/shared/export"

import { useRenderExport } from "./render-context"
import type { ExportRequest, ExportResult } from "./request"

type Preview = { request: ExportRequest; result: ExportResult; url?: string } | { request: ExportRequest; failed: true }

export function usePreview(request: ExportRequest | undefined) {
  const render = useRenderExport()
  const [preview, setPreview] = useState<Preview>()

  useEffect(() => {
    if (!request) return
    const controller = new AbortController()
    let url: string | undefined
    void render(request, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      if (result.blob && result.blob.size <= maximumExportBytes) url = URL.createObjectURL(result.previewBlob ?? result.blob)
      setPreview({ request, result, url })
    }).catch(() => {
      if (!controller.signal.aborted) setPreview({ request, failed: true })
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [request, render])

  return request && preview?.request === request ? preview : undefined
}
