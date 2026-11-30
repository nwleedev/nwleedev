import { CircleAlert, ImagePlus, LoaderCircle } from "lucide-react"
import { createContext, useContext, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { FileTrigger } from "react-aria-components/FileTrigger"

import { FilePicker, IconButton } from "@/shared/ui"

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

export function UploadButton() {
  const { pending, upload } = useUpload()
  return (
    <FilePicker accept={imageTypes} className="editor-empty-upload" label="캔버스에 이미지 추가" disabled={pending} multiple
      onPick={(files) => void upload(files)}>
      <UploadLabel pending={pending} />
    </FilePicker>
  )
}

function UploadLabel({ pending }: Pick<UploadState, "pending">) {
  return <>
    {pending ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <ImagePlus aria-hidden="true" />}
    <span>이미지 추가</span>
  </>
}

type UploadToolProps = { noticeHost: HTMLDivElement | null }

export function UploadTool({ noticeHost }: UploadToolProps) {
  const { pending, upload } = useUpload()
  function selectFiles(files: FileList | null) {
    if (files) void upload(Array.from(files))
  }

  return (
    <FileTrigger acceptedFileTypes={imageTypes} allowsMultiple onSelect={selectFiles}>
      <IconButton className="editor-image-upload" aria-label="이미지 추가" isDisabled={pending}>
        <UploadLabel pending={pending} />
      </IconButton>
      {noticeHost ? createPortal(<UploadNotice />, noticeHost) : <UploadNotice />}
    </FileTrigger>
  )
}

function UploadNotice() {
  const { pending, failedCount } = useUpload()
  return (
    <div className="editor-upload-status" role="status">
      {pending && <span>이미지를 추가하는 중입니다.</span>}
      {failedCount > 0 && <>
        <p><CircleAlert aria-hidden="true" />이미지 {failedCount}개를 추가하지 못했습니다.</p>
        <IconButton className="editor-upload-retry" aria-label="이미지 추가 다시 시도">다시 시도</IconButton>
      </>}
    </div>
  )
}
