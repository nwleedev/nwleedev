import { Check, CircleAlert, Ellipsis, FileArchive, LoaderCircle } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Menu, MenuItem, MenuTrigger } from "react-aria-components/Menu"
import { Popover } from "react-aria-components/Popover"
import { useEffect, useState } from "react"

import { downloadBlob, downloadName } from "@/shared/download"

import { usePrepareArchive } from "./archive-context"
import { maxOriginals, OriginalCountExceeded } from "./model/limits"
import "./project-download.css"

type ProjectDownloadProps = {
  beforeDownload: () => Promise<unknown>
  mobile: boolean
}

type DownloadStatus = "idle" | "pending" | "failed" | "too-many-images" | "requested"

const savedNoticeDuration = 5000
const archiveLabel = "편집용 ZIP 저장"

export function ProjectDownload({ beforeDownload, mobile }: ProjectDownloadProps) {
  const prepare = usePrepareArchive()
  const [status, setStatus] = useState<DownloadStatus>("idle")
  const pending = status === "pending"
  const error = status === "failed"
    ? "편집 파일을 저장하지 못했습니다. 다시 시도해 주세요."
    : status === "too-many-images" ? `편집용 ZIP에는 원본 이미지를 최대 ${maxOriginals}장까지 담을 수 있습니다.` : undefined

  useEffect(() => {
    if (status !== "requested") return
    const timer = window.setTimeout(() => setStatus("idle"), savedNoticeDuration)
    return () => window.clearTimeout(timer)
  }, [status])

  async function download() {
    setStatus("pending")
    try {
      await beforeDownload()
      const archive = await prepare()
      downloadBlob(archive.blob, downloadName(archive.title, "zip"))
      setStatus("requested")
    } catch (error) {
      setStatus(error instanceof OriginalCountExceeded ? "too-many-images" : "failed")
    }
  }

  return (
    <div className="project-download">
      {mobile ? <MenuTrigger>
        <Button className="project-download-menu-trigger" type="button" aria-label="파일 메뉴" isPending={pending}>
          {pending ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <Ellipsis aria-hidden="true" />}
        </Button>
        <Popover className="project-download-menu">
          <Menu aria-label="파일 메뉴">
            <MenuItem textValue={archiveLabel} onAction={() => void download()}>
              <FileArchive aria-hidden="true" />{archiveLabel}
            </MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger> : <Button className="project-download-button" type="button" isPending={pending} onPress={() => void download()}>
        {pending ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <FileArchive aria-hidden="true" />}
        <span>{archiveLabel}</span>
      </Button>}
      <div className="project-download-status">
        <span role="status" className="project-download-pending">{pending && "편집용 ZIP 준비 중"}</span>
        {error && <p role="alert"><CircleAlert aria-hidden="true" />{error}</p>}
        {status === "requested" && <p role="status" className="project-download-toast">
          <Check aria-hidden="true" />편집용 ZIP 다운로드를 요청했습니다
        </p>}
      </div>
    </div>
  )
}
