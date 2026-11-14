import { ImagePlus } from "lucide-react"
import { FileTrigger } from "react-aria-components/FileTrigger"
import { Button } from "react-aria-components/Button"
import { useState } from "react"

import { useEditPlacement } from "@/features/edit-project"

import { readImage } from "../model/read-image"

export function ImageUpload({ onAdded }: { onAdded: (id: string) => void }) {
  const { addImage } = useEditPlacement()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function upload(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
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
      <FileTrigger acceptedFileTypes={["image/*"]} onSelect={(files) => void upload(files)}>
        <Button className="editor-image-upload" type="button" aria-label="이미지 추가" isDisabled={pending}>
          <ImagePlus aria-hidden="true" />
        </Button>
      </FileTrigger>
      {failed && <p role="alert">이미지를 추가하지 못했습니다.</p>}
    </div>
  )
}
