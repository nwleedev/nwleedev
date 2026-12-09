import { useId, useState } from "react"

import { maximumQuality, type Placement } from "@/entities/project"
import { FieldError, useImageQuality } from "@/features/edit-project"
import { ImageQualityPreview } from "@/features/export-image"
import { PercentSlider } from "@/shared/ui"

type ImageQualityProps = {
  placement: Pick<Placement, "id" | "quality" | "width" | "height" | "crop">
  original: Blob
}

export function ImageQuality({ placement, original }: ImageQualityProps) {
  const [source] = useState(() => original)
  const { value, preview, failed, showQuality, saveQuality } = useImageQuality(placement)
  const errorId = useId()

  return (
    <div className="editor-image-quality">
      <PercentSlider label="이미지별 JPG 품질" minValue={0} value={value} formatValue={String}
        aria-describedby={failed ? errorId : undefined} onChange={showQuality} onChangeEnd={saveQuality} />
      <ImageQualityPreview original={source} width={placement.width}
        height={placement.height} quality={preview / maximumQuality} crop={placement.crop} />
      <FieldError id={errorId} message="이미지 품질을 저장하지 못했습니다. 다시 조절하세요." visible={failed} />
    </div>
  )
}
