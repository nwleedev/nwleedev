import { useEffect, useRef, useState } from "react"

import { maximumExportBytes } from "@/shared/export"

import { useRenderExport } from "./render-context"
import type { ExportRequest, ExportResult } from "./request"

type Preview = { request: ExportRequest; result: ExportResult } | { request: ExportRequest; failed: true }

export function usePreview(request: ExportRequest | undefined) {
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
    let decodingUrl: string | undefined

    function revokeDecodingUrl() {
      if (decodingUrl === undefined) return
      URL.revokeObjectURL(decodingUrl)
      decodingUrl = undefined
    }

    void render(request, controller.signal).then(async (result) => {
      if (controller.signal.aborted) return
      if (result.blob.size <= maximumExportBytes) {
        const url = URL.createObjectURL(result.blob)
        decodingUrl = url
        try {
          const image = new Image()
          image.src = url
          await image.decode()
          if (controller.signal.aborted) return
          imageUrls.current.add(url)
          decodingUrl = undefined
          setImageUrl(url)
        } finally {
          revokeDecodingUrl()
        }
      }
      setPreview({ request, result })
    }).catch(() => {
      if (!controller.signal.aborted) setPreview({ request, failed: true })
    })
    return () => {
      controller.abort()
      revokeDecodingUrl()
    }
  }, [request, render])

  const current = request && preview?.request === request ? preview : undefined
  return { current, imageUrl: request ? imageUrl : undefined }
}
