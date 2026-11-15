import { ImagePlus } from "lucide-react"
import { useState } from "react"

import { FilePicker } from "@/shared/ui"

import { useEditPlacement } from "../operations"

import { readImage } from "../model/read-image"

type Props = { onAdded: (id: string) => void }

export function ImageUpload({ onAdded }: Props) {
  const { addImage } = useEditPlacement()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function upload(file: File) {
    setPending(true)
    setFailed(false)
    try {
      const image = await readImage(file)
      await addImage(image)
      onAdded(image.id)
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div>
      <FilePicker accept={["image/*"]} className="editor-image-upload" label="이미지 추가" disabled={pending}
        onPick={(file) => void upload(file)}>
        <ImagePlus aria-hidden="true" />
      </FilePicker>
      {failed && <p role="alert">이미지를 추가하지 못했습니다.</p>}
    </div>
  )
}
