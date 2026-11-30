import { CircleAlert, LoaderCircle, Upload, X } from "lucide-react"
import { Dialog } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { Modal, ModalOverlay } from "react-aria-components/Modal"
import { Button } from "react-aria-components/Button"
import { useRef } from "react"

import { FilePicker, IconButton, ImageThumbnail, useMobileLayout } from "@/shared/ui"

import { useProjectImport } from "./model/use-project-import"
import "./project-import.css"

const archiveTypes = [".zip", "application/zip"]
const fileErrors = {
  invalid: "프로젝트 편집 정보를 읽지 못했습니다.",
  "unsupported-version": "지원하지 않는 ZIP 버전입니다.",
  "limit-exceeded": "편집용 ZIP의 파일 한도를 넘었습니다.",
}

export function ProjectImport() {
  const { status, filename, hasProject, preview, inspect, confirm, reset } = useProjectImport()
  const dialog = useRef<HTMLElement>(null)
  const mobile = useMobileLayout()
  const reading = status === "reading"
  const preparingPreview = hasProject && preview === undefined
  const saving = status === "saving"
  const busy = reading || saving
  const fileError = status === "invalid" || status === "unsupported-version" || status === "limit-exceeded"
    ? fileErrors[status] : undefined

  function pick(files: readonly File[]) {
    const file = files[0]
    if (!file) return
    dialog.current?.focus({ preventScroll: true })
    void inspect(file)
  }

  return (
    <>
      <FilePicker className="projects-action" accept={archiveTypes} label="ZIP 불러오기" onPick={pick}>
        <Upload aria-hidden="true" />
        <span className="projects-action-label">ZIP 불러오기</span>
      </FilePicker>
      <ModalOverlay className="project-import-overlay" data-mobile={mobile} isOpen={status !== undefined}
        isKeyboardDismissDisabled={saving} onOpenChange={(open) => {
          if (!open) reset()
        }}>
        <Modal className="project-import">
          <Dialog ref={dialog} className="project-import-dialog">
            <header className="project-import-heading">
              <Heading slot="title">프로젝트 불러오기</Heading>
              <IconButton className="project-import-close" aria-label="프로젝트 불러오기 닫기"
                autoFocus isDisabled={saving} onPress={reset}>
                <X aria-hidden="true" />
              </IconButton>
            </header>
            <div className="project-import-body">
              <p className="project-import-filename">{filename}</p>
              <div className="canvas-preview-tile project-import-preview">
                {(reading || preparingPreview) ? (
                  <span aria-hidden="true"><LoaderCircle className="status-progress" /></span>
                ) : (
                  <ImageThumbnail original={fileError ? null : preview?.image} alt="프로젝트 캔버스 미리보기" />
                )}
              </div>
              <div className="project-import-status">
                {busy && <p role="status">{saving && <LoaderCircle className="status-progress" aria-hidden="true" />}
                  {saving ? "프로젝트를 저장하는 중입니다." : "파일을 확인하는 중입니다."}
                </p>}
                {preparingPreview && !saving && <p role="status">미리보기를 준비하는 중입니다.</p>}
                {fileError && <>
                  <p role="alert"><CircleAlert aria-hidden="true" />{fileError}</p>
                  <FilePicker className="project-import-retry" accept={archiveTypes}
                    label="파일 다시 선택" onPick={pick}>파일 다시 선택</FilePicker>
                </>}
                {status === "failed" && <p role="alert"><CircleAlert aria-hidden="true" />프로젝트를 저장하지 못했습니다.</p>}
              </div>
            </div>
            <footer className="project-import-actions">
              <Button type="button" isDisabled={saving} onPress={reset}>취소</Button>
              <Button className="project-import-confirm" type="button" isDisabled={!hasProject} isPending={saving}
                onPress={() => void confirm()}>{status === "failed" ? "다시 시도" : "불러오기"}</Button>
            </footer>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  )
}
