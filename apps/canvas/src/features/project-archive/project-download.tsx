import { FileArchive } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { useState } from "react"

import { downloadBlob, downloadName } from "@/shared/download"

import { usePrepareArchive } from "./archive-context"
import { maxOriginals, OriginalCountExceeded } from "./model/limits"

type ProjectDownloadProps = {
  beforeDownload: () => Promise<unknown>
}

export function ProjectDownload({ beforeDownload }: ProjectDownloadProps) {
  const prepare = usePrepareArchive()
  const [status, setStatus] = useState<"idle" | "pending" | "failed" | "too-many-images">("idle")

  async function download() {
    setStatus("pending")
    try {
      await beforeDownload()
      const archive = await prepare()
      downloadBlob(archive.blob, downloadName(archive.title, "zip"))
      setStatus("idle")
    } catch (error) {
      setStatus(error instanceof OriginalCountExceeded ? "too-many-images" : "failed")
    }
  }

  return (
    <div>
      <Button type="button" isDisabled={status === "pending"} onPress={() => void download()}>
        <FileArchive aria-hidden="true" />
        <span className="archive-download-label">{status === "pending" ? "편집 파일 준비 중" : "편집 파일 저장"}</span>
        <span className="archive-download-compact">{status === "pending" ? "준비 중" : "ZIP 저장"}</span>
      </Button>
      {status === "failed" && <p role="alert">편집 파일을 저장하지 못했습니다.</p>}
      {status === "too-many-images" && <p role="alert">편집용 ZIP에는 원본 이미지를 최대 {maxOriginals}장까지 담을 수 있습니다.</p>}
    </div>
  )
}
