import { CircleAlert, ImagePlus, LoaderCircle } from "lucide-react"
import { useState } from "react"

import { FilePicker } from "@/shared/ui"

import { useEditPlacement } from "../operations"

type ImageUploadProps = { onAdded: (id: string) => void; empty: boolean }

export function ImageUpload({ onAdded, empty }: ImageUploadProps) {
  const { addImages } = useEditPlacement()
  const [pending, setPending] = useState(false)
  const [failedNames, setFailedNames] = useState<string[]>([])

  async function upload(files: readonly File[]) {
    if (files.length === 0) return
    setPending(true)
    setFailedNames([])
    try {
      const result = await addImages(files)
      if (result.lastAddedId) onAdded(result.lastAddedId)
      setFailedNames(result.failedNames)
    } catch {
      setFailedNames(files.map(({ name }) => name))
    } finally {
      setPending(false)
    }
  }

  return (
    <div>
      <FilePicker accept={["image/*"]} className="editor-image-upload" label="이미지 추가" disabled={pending} multiple
        onPick={(files) => void upload(files)}>
        {pending ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <ImagePlus aria-hidden="true" />}
        {empty && <span>이미지 추가</span>}
      </FilePicker>
      <div className="editor-upload-status" role="status">
        {pending && <span>이미지를 추가하는 중입니다.</span>}
        {failedNames.length > 0 && <>
          <p><CircleAlert aria-hidden="true" />{failedNames.length}개 이미지를 추가하지 못했습니다.</p>
          <FilePicker accept={["image/*"]} label="이미지 추가 다시 시도" multiple
            onPick={(files) => void upload(files)}>다시 시도</FilePicker>
        </>}
      </div>
    </div>
  )
}
