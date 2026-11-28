import { useMemo } from "react"

import type { ExportImage, ExportRequest } from "../model/request"
import { usePreview } from "../model/use-preview"

const previewWidth = 320
const previewHeight = 240
const fullQuality = 1

type Props = {
  original: Blob
  width: number
  height: number
  quality: number
  crop?: ExportImage["crop"]
}

export function ImageQualityPreview({ original, width, height, quality, crop }: Props) {
  const { x: cropX, y: cropY = 0, width: cropWidth = 0, height: cropHeight = 0 } = crop ?? {}
  const request = useMemo<ExportRequest>(() => {
    const scale = Math.min(fullQuality, previewWidth / width, previewHeight / height)
    const bounds = { x: 0, y: 0, width: Math.ceil(width * scale), height: Math.ceil(height * scale) }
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
      paper: theme.getPropertyValue("--surface").trim(),
    }
  }, [original, width, height, quality, cropX, cropY, cropWidth, cropHeight])
  const { current, imageUrl } = usePreview(request)
  const failed = current && "failed" in current
  return <>
    {imageUrl && <img className="image-quality-preview" src={imageUrl} alt="선택한 이미지의 JPG 품질 미리보기" />}
    {failed && <p role="alert">품질 미리보기를 만들지 못했습니다.</p>}
    {!imageUrl && !failed && <p role="status">품질 미리보기를 만드는 중입니다.</p>}
  </>
}
