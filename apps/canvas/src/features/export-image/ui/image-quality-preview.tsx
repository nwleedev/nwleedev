import { useMemo } from "react"

import type { ExportRequest } from "../model/request"
import { usePreview } from "../model/use-preview"

const previewWidth = 320
const previewHeight = 240
const fullQuality = 1

type Props = {
  original: Blob
  width: number
  height: number
  quality: number
}

export function ImageQualityPreview({ original, width, height, quality }: Props) {
  const request = useMemo<ExportRequest>(() => {
    const scale = Math.min(fullQuality, previewWidth / width, previewHeight / height)
    const bounds = { x: 0, y: 0, width: Math.ceil(width * scale), height: Math.ceil(height * scale) }
    const theme = getComputedStyle(document.documentElement)
    return {
      bounds,
      format: "jpg",
      quality: fullQuality,
      images: [{ id: "preview", rect: bounds, original, quality }],
      ink: theme.getPropertyValue("--text").trim(),
      paper: theme.getPropertyValue("--surface").trim(),
    }
  }, [original, width, height, quality])
  const preview = usePreview(request)
  if (preview && "failed" in preview) return <p role="alert">품질 미리보기를 만들지 못했습니다.</p>
  return preview && "url" in preview && preview.url
    ? <img className="image-quality-preview" src={preview.url} alt="선택한 이미지의 JPG 품질 미리보기" />
    : <p role="status">품질 미리보기를 만드는 중입니다.</p>
}
