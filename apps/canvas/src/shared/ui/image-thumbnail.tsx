import { Image as ImageIcon, ImageOff } from "lucide-react"
import { useState } from "react"

import { BlobImage } from "./blob-image"

type ImageThumbnailProps = { original?: Blob | null; alt: string }

export function ImageThumbnail({ original, alt }: ImageThumbnailProps) {
  const [failed, setFailed] = useState<Blob>()
  if (original && original !== failed) return <BlobImage original={original} alt={alt} onError={() => setFailed(original)} />

  const unavailable = original !== undefined
  return <span className="image-thumbnail-placeholder" role="img"
    aria-label={unavailable ? "미리보기를 불러오지 못했습니다." : "이미지 없음"} data-error={unavailable || undefined}>
    {unavailable ? <ImageOff aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}
  </span>
}
