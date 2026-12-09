import { memo, useMemo, useRef } from "react"

import type { ExportImage, ExportRequest } from "../model/request"
import { usePreview } from "../model/use-preview"
import { PreviewFeedback } from "./preview-feedback"

import "./image-quality-preview.css"

const previewWidth = 320
const previewHeight = 240
const fullQuality = 1

type ImageQualityPreviewProps = {
  original: Blob
  width: number
  height: number
  quality: number
  crop?: ExportImage["crop"]
}

export const ImageQualityPreview = memo(function ImageQualityPreview({
  original, width, height, quality, crop,
}: ImageQualityPreviewProps) {
  const frame = useRef<HTMLDivElement>(null)
  const { x: cropX, y: cropY = 0, width: cropWidth = 0, height: cropHeight = 0 } = crop ?? {}
  const scale = Math.min(fullQuality, previewWidth / width, previewHeight / height)
  const outputWidth = Math.ceil(width * scale)
  const outputHeight = Math.ceil(height * scale)
  const request = useMemo<ExportRequest>(() => {
    const bounds = { x: 0, y: 0, width: outputWidth, height: outputHeight }
    const theme = getComputedStyle(document.documentElement)
    return {
      bounds,
      format: "jpg",
      quality: fullQuality,
      images: [{
        id: "preview", rect: bounds, original, quality,
        crop: cropX === undefined ? undefined : { x: cropX, y: cropY, width: cropWidth, height: cropHeight },
      }],
      ink: theme.getPropertyValue("--text").trim(),
    }
  }, [original, outputWidth, outputHeight, quality, cropX, cropY, cropWidth, cropHeight])
  const { current, image, retry } = usePreview(request)
  const failed = current !== undefined && "failed" in current

  function recover() {
    frame.current?.focus({ preventScroll: true })
    retry()
  }

  return <div ref={frame} className="image-quality-preview" role="region" aria-label="이미지별 JPG 품질 미리보기" tabIndex={-1}>
    {image && <img src={image.url} alt="선택한 이미지의 JPG 품질 미리보기" />}
    <PreviewFeedback subject="품질 미리보기" loading={!image && !current} onRetry={failed ? recover : undefined} />
  </div>
})
