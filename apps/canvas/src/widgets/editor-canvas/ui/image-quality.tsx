import { useEffect, useRef, useState } from "react"

import type { Asset, Placement } from "@/entities/project"
import { useEditPlacement } from "@/features/edit-project"
import { ImageQualityPreview } from "@/features/export-image"
import { PercentSlider } from "@/shared/ui"

const maximumQuality = 100
const previewDelay = 120

type ImageQualityProps = { placement: Placement; original: Asset }

export function ImageQuality({ placement, original }: ImageQualityProps) {
  const { updateQuality } = useEditPlacement()
  const [source] = useState(() => original.original)
  const [draft, setDraft] = useState<number>()
  const [preview, setPreview] = useState<number>()
  const [failed, setFailed] = useState(false)
  const latestChange = useRef<symbol>(undefined)
  const value = draft ?? placement.quality

  useEffect(() => {
    const timeout = setTimeout(() => setPreview(value), previewDelay)
    return () => clearTimeout(timeout)
  }, [value])

  function showQuality(quality: number) {
    const change = Symbol()
    latestChange.current = change
    setDraft(quality)
    setFailed(false)
    return change
  }

  async function save(quality: number) {
    const change = showQuality(quality)
    try {
      await updateQuality(placement.id, quality)
    } catch {
      if (latestChange.current === change) setFailed(true)
    } finally {
      if (latestChange.current === change) setDraft(undefined)
    }
  }

  return (
    <div className="editor-image-quality">
      <PercentSlider label="이 이미지의 JPG 품질" minValue={0} value={value}
        onChange={showQuality} onChangeEnd={(quality) => void save(quality)} />
      {preview !== undefined && (
        <ImageQualityPreview original={source} width={placement.width}
          height={placement.height} quality={preview / maximumQuality} crop={placement.crop} />
      )}
      {failed && <p role="alert">이미지 품질을 저장하지 못했습니다. 값을 다시 조절해 주세요.</p>}
    </div>
  )
}
