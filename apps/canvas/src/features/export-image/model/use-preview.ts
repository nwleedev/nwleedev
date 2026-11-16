import { useEffect, useRef, useState } from "react"

import { maximumExportBytes } from "@/shared/export"

import { useRenderExport } from "./render-context"
import type { ExportRequest, ExportResult } from "./request"

type Preview = { request: ExportRequest; result: ExportResult } | { request: ExportRequest; failed: true }

export function usePreview(request: ExportRequest | undefined, { showImage = true } = {}) {
  const render = useRenderExport()
  const [preview, setPreview] = useState<Preview>()
  const [imageUrl, setImageUrl] = useState<string>()
  const imageUrls = useRef(new Set<string>())

  useEffect(() => {
    const urls = imageUrls.current
    return () => {
      for (const url of urls) URL.revokeObjectURL(url)
      urls.clear()
    }
  }, [])

  useEffect(() => {
    const urls = imageUrls.current
    for (const url of urls) {
      if (url === imageUrl) continue
      URL.revokeObjectURL(url)
      urls.delete(url)
    }
  }, [imageUrl])

  useEffect(() => {
    if (!request) return
    const controller = new AbortController()
    void render(request, controller.signal).then(async (result) => {
      if (controller.signal.aborted) return
      if (showImage && result.blob.size <= maximumExportBytes) {
        const url = URL.createObjectURL(result.blob)
        const image = new Image()
        image.src = url
        try {
          await image.decode()
          if (controller.signal.aborted) return
          imageUrls.current.add(url)
          setImageUrl(url)
        } finally {
          if (!imageUrls.current.has(url)) URL.revokeObjectURL(url)
        }
      }
      setPreview({ request, result })
    }).catch(() => {
      if (!controller.signal.aborted) setPreview({ request, failed: true })
    })
    return () => controller.abort()
  }, [request, render, showImage])

  const current = request && preview?.request === request ? preview : undefined
  return { current, imageUrl: request ? imageUrl : undefined }
}
