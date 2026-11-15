import { ImagePlus } from "lucide-react"
import { useState } from "react"

import { FilePicker } from "@/shared/ui"

import { useEditPlacement } from "../operations"

import { readImage } from "../model/read-image"
import { uploadImages } from "../model/upload-images"

type Props = { onAdded: (id: string) => void }

export function ImageUpload({ onAdded }: Props) {
  const { addImage } = useEditPlacement()
  const [pending, setPending] = useState(false)
  const [failedNames, setFailedNames] = useState<string[]>([])

  async function upload(files: readonly File[]) {
    if (files.length === 0) return
    setPending(true)
    setFailedNames([])
    try {
      const result = await uploadImages(files, readImage, addImage)
      if (result.lastAddedId) onAdded(result.lastAddedId)
      setFailedNames(result.failedNames)
    } finally {
      setPending(false)
    }
  }

  return (
    <div>
      <FilePicker accept={["image/*"]} className="editor-image-upload" label="이미지 추가" disabled={pending} multiple
        onPick={(files) => void upload(files)}>
        <ImagePlus aria-hidden="true" />
      </FilePicker>
      {failedNames.length > 0 && <p role="alert">다음 이미지를 추가하지 못했습니다: {failedNames.join(", ")}</p>}
    </div>
  )
}
