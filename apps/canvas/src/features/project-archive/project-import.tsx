import { CircleAlert, LoaderCircle, Upload, X } from "lucide-react"
import { Dialog } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { ModalOverlay } from "react-aria-components/Modal"
import { Button } from "react-aria-components/Button"
import { useRef, useState } from "react"

import { canStartSheetBodyGesture, FilePicker, IconButton, ImageThumbnail, SheetHandle, useMobileLayout, ViewportSheet } from "@/shared/ui"

import { maxExtractedMiB, maxOriginalPixels, maxOriginals, maxZipMiB } from "./model/limits"
import { useProjectImport, type ImportIssue } from "./model/use-project-import"
import "./project-import.css"

const archiveTypes = [".zip", "application/zip"]
const fileErrors = {
  invalid: "프로젝트 편집 정보를 읽지 못했습니다.",
  "unsupported-version": "지원하지 않는 ZIP 버전입니다.",
  "zip-size": `ZIP 파일이 ${maxZipMiB} MiB를 초과했습니다.`,
  "extracted-size": `압축을 푼 데이터가 ${maxExtractedMiB} MiB를 초과했습니다.`,
  "original-count": `ZIP에 넣을 수 있는 원본 이미지는 최대 ${maxOriginals}장입니다.`,
  "original-pixels": `원본 이미지의 총 픽셀 수가 ${maxOriginalPixels.toLocaleString("ko-KR")}개를 초과했습니다.`,
} satisfies Record<ImportIssue, string>

export function ProjectImport() {
  const { status, fileIssue, filename, canConfirm, preview, inspect, confirm, reset } = useProjectImport()
  const dialog = useRef<HTMLElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const mobile = useMobileLayout()
  const reading = status === "reading"
  const preparingPreview = status === "preparing-preview"
  const saving = status === "saving"
  const busy = reading || saving
  const fileError = fileIssue && fileErrors[fileIssue]

  function close() {
    setExpanded(false)
    reset()
  }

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
          if (!open) close()
        }}>
        <ViewportSheet sheetRef={sheet} className="project-import draggable-sheet" anchored={mobile} expanded={expanded}>
          <Dialog ref={dialog} className="project-import-dialog">
            {mobile && <SheetHandle sheet={sheet} expanded={expanded} onExpandedChange={setExpanded}
              expandLabel="프로젝트 불러오기 시트 전체 화면으로 펼치기" collapseLabel="프로젝트 불러오기 시트 접기"
              onDismiss={close} disabled={saving}
              onBodyPointerDown={(event) => canStartSheetBodyGesture(event, expanded, ".project-import-body")} />}
            <header className="project-import-heading">
              <Heading slot="title">프로젝트 불러오기</Heading>
              <IconButton className="project-import-close" aria-label="프로젝트 불러오기 닫기"
                autoFocus isDisabled={saving} onPress={close}>
                <X aria-hidden="true" />
              </IconButton>
            </header>
            <div className="project-import-body">
              <p className="project-import-filename">{filename}</p>
              <div className="canvas-preview-tile project-import-preview">
                {(reading || preparingPreview) ? (
                  <span aria-hidden="true"><LoaderCircle className="status-progress" /></span>
                ) : (
                  <ImageThumbnail original={fileError ? null : preview} alt="프로젝트 캔버스 미리보기" />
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
              <Button type="button" isDisabled={saving} onPress={close}>취소</Button>
              <Button className="project-import-confirm" type="button" isDisabled={!canConfirm} isPending={saving}
                onPress={() => void confirm()}>{status === "failed" ? "다시 시도" : "불러오기"}</Button>
            </footer>
          </Dialog>
        </ViewportSheet>
      </ModalOverlay>
    </>
  )
}
