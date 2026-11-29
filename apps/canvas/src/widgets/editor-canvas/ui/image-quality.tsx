import { useState } from "react"

import { maximumQuality, type Placement } from "@/entities/project"
import { useImageQuality } from "@/features/edit-project"
import { ImageQualityPreview } from "@/features/export-image"
import { PercentSlider } from "@/shared/ui"

type ImageQualityProps = {
  placement: Pick<Placement, "id" | "quality" | "width" | "height" | "crop">
  original: Blob
}

export function ImageQuality({ placement, original }: ImageQualityProps) {
  const [source] = useState(() => original)
  const { value, preview, failed, showQuality, saveQuality } = useImageQuality(placement)

  return (
    <div className="editor-image-quality">
      <PercentSlider label="이 이미지의 JPG 품질" minValue={0} value={value}
        onChange={showQuality} onChangeEnd={saveQuality} />
      {preview !== undefined && (
        <ImageQualityPreview original={source} width={placement.width}
          height={placement.height} quality={preview / maximumQuality} crop={placement.crop} />
      )}
      {failed && <p role="alert">이미지 품질을 저장하지 못했습니다. 값을 다시 조절해 주세요.</p>}
    </div>
  )
}
