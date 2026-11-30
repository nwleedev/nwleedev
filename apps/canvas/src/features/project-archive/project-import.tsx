import { CircleAlert, ImageOff, LoaderCircle, Upload, X } from "lucide-react"
import { Dialog } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { Modal, ModalOverlay } from "react-aria-components/Modal"
import { Button } from "react-aria-components/Button"

import { BlobImage, FilePicker, IconButton } from "@/shared/ui"

import { useProjectImport } from "./model/use-project-import"
import "./project-import.css"

const archiveTypes = [".zip", "application/zip"]
const fileErrors = {
  invalid: "편집 파일을 읽을 수 없습니다.",
  "unsupported-version": "이 버전의 편집 파일은 열 수 없습니다.",
  "limit-exceeded": "편집용 ZIP의 파일 한도를 넘었습니다.",
}

export function ProjectImport() {
  const { status, filename, hasProject, original, inspect, confirm, reset } = useProjectImport()
  const saving = status === "saving"
  const busy = status === "reading" || saving
  const fileError = status === "invalid" || status === "unsupported-version" || status === "limit-exceeded"
    ? fileErrors[status] : undefined

  function pick(files: readonly File[]) {
    const file = files[0]
    if (file) void inspect(file)
  }

  return (
    <>
      <FilePicker className="projects-action" accept={archiveTypes} label="ZIP 불러오기" onPick={pick}>
        <Upload aria-hidden="true" />
        <span className="projects-action-label">ZIP 불러오기</span>
      </FilePicker>
      <ModalOverlay className="project-import-overlay" isOpen={status !== undefined}
        isKeyboardDismissDisabled={saving} onOpenChange={(open) => {
          if (!open) reset()
        }}>
        <Modal className="project-import">
          <Dialog className="project-import-dialog">
            <header className="project-import-heading">
              <Heading slot="title">프로젝트 불러오기</Heading>
              <IconButton aria-label="프로젝트 불러오기 닫기" isDisabled={saving} onPress={reset}>
                <X aria-hidden="true" />
              </IconButton>
            </header>
            <div className="project-import-body">
              <p className="project-import-filename">{filename}</p>
              <div className="project-import-preview">
                {original && <BlobImage original={original} alt="프로젝트 대표 이미지" />}
                {hasProject && !original && <span><ImageOff aria-hidden="true" />빈 캔버스</span>}
              </div>
              <div className="project-import-status">
                {busy && <p role="status"><LoaderCircle className="status-progress" aria-hidden="true" />
                  {saving ? "프로젝트를 저장하는 중입니다." : "파일을 확인하는 중입니다."}
                </p>}
                {fileError && <>
                  <p role="alert"><CircleAlert aria-hidden="true" />{fileError}</p>
                  <FilePicker accept={archiveTypes} label="파일 다시 선택" onPick={pick}>파일 다시 선택</FilePicker>
                </>}
                {status === "failed" && <p role="alert"><CircleAlert aria-hidden="true" />프로젝트를 저장하지 못했습니다.</p>}
              </div>
            </div>
            <footer className="project-import-actions">
              <Button type="button" isDisabled={saving} onPress={reset}>취소</Button>
              <Button className="project-import-confirm" type="button" isDisabled={!hasProject || saving}
                onPress={() => void confirm()}>{status === "failed" ? "다시 시도" : "불러오기"}</Button>
            </footer>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  )
}
