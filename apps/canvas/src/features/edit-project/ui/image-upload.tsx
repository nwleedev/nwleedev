import { CircleAlert, ImagePlus, LoaderCircle } from "lucide-react"
import { createContext, useContext, useRef, useState, type ReactNode } from "react"

import { FilePicker } from "@/shared/ui"

import { useEditPlacement } from "../operations"

type ImageUploadProps = { onAdded: (id: string) => void; children: ReactNode }
type UploadState = { pending: boolean; failedCount: number; upload: (files: readonly File[]) => Promise<void> }

const UploadContext = createContext<UploadState | null>(null)
const imageTypes = ["image/*"]

function useUpload() {
  const upload = useContext(UploadContext)
  if (!upload) throw new Error("Image upload controls require an upload session")
  return upload
}

export function ImageUpload({ onAdded, children }: ImageUploadProps) {
  const { addImages } = useEditPlacement()
  const inFlight = useRef(false)
  const [pending, setPending] = useState(false)
  const [failedCount, setFailedCount] = useState(0)

  async function upload(files: readonly File[]) {
    if (inFlight.current || files.length === 0) return
    inFlight.current = true
    setPending(true)
    setFailedCount(0)
    try {
      const result = await addImages(files)
      if (result.lastAddedId) onAdded(result.lastAddedId)
      setFailedCount(result.failedNames.length)
    } catch {
      setFailedCount(files.length)
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  return <UploadContext value={{ pending, failedCount, upload }}>{children}</UploadContext>
}

type UploadButtonProps = { surface: "canvas" | "toolbar" }

const uploadActions = {
  canvas: { className: "editor-empty-upload", label: "캔버스에 이미지 추가" },
  toolbar: { className: "editor-image-upload", label: "이미지 추가" },
} as const

export function UploadButton({ surface }: UploadButtonProps) {
  const { pending, upload } = useUpload()
  const { className, label } = uploadActions[surface]
  return (
    <FilePicker accept={imageTypes} className={className} label={label} disabled={pending} multiple
      onPick={(files) => void upload(files)}>
      {pending ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <ImagePlus aria-hidden="true" />}
      <span>이미지 추가</span>
    </FilePicker>
  )
}

export function UploadTool() {
  const { pending, failedCount, upload } = useUpload()
  return (
    <div className="editor-upload">
      <UploadButton surface="toolbar" />
      <div className="editor-upload-status" role="status">
        {pending && <span>이미지를 추가하는 중입니다.</span>}
        {failedCount > 0 && <>
          <p><CircleAlert aria-hidden="true" />{failedCount}개 이미지를 추가하지 못했습니다.</p>
          <FilePicker accept={imageTypes} label="이미지 추가 다시 시도" multiple
            onPick={(files) => void upload(files)}>다시 시도</FilePicker>
        </>}
      </div>
    </div>
  )
}
