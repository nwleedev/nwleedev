import { useCallback, useEffect, useRef, useState } from "react"

import { maximumExportBytes } from "@/shared/export"

import { useRenderExport } from "./render-context"
import type { ExportRequest, ExportResult } from "./request"

type Preview = { result: ExportResult } | { failed: true }
type PreviewImage = { url: string; request: ExportRequest }

export function usePreview(request: ExportRequest | undefined) {
  const render = useRenderExport()
  const [attempt, setAttempt] = useState(0)
  const [preview, setPreview] = useState<{ attempt: number; request: ExportRequest; outcome: Preview }>()
  const [image, setImage] = useState<PreviewImage>()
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
      if (url === image?.url) continue
      URL.revokeObjectURL(url)
      urls.delete(url)
    }
  }, [image])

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
          const decoded = new Image()
          decoded.src = url
          await decoded.decode()
          if (controller.signal.aborted) return
          imageUrls.current.add(url)
          decodingUrl = undefined
          setImage({ url, request })
        } finally {
          revokeDecodingUrl()
        }
      }
      setPreview({ attempt, request, outcome: { result } })
    }).catch(() => {
      if (!controller.signal.aborted) setPreview({ attempt, request, outcome: { failed: true } })
    })
    return () => {
      controller.abort()
    }
  }, [attempt, request, render])

  const retry = useCallback(() => {
    setAttempt((value) => value + 1)
  }, [])
  const matchesCurrent = (preview?.request === request) && (preview?.attempt === attempt)
  const current = matchesCurrent ? preview.outcome : undefined
  return { current, image: request ? image : undefined, retry }
}
