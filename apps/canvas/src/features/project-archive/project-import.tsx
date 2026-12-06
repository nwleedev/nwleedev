import { CircleAlert, LoaderCircle, RotateCw, Upload, X } from "lucide-react"
import { Dialog } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { Modal, ModalOverlay } from "react-aria-components/Modal"
import { Button } from "react-aria-components/Button"
import { SheetContent } from "react-aria-components/Sheet"
import { useCallback, useRef, useState, type PropsWithChildren } from "react"
import { useNavigate } from "react-router"

import { AriaMobileSheet, FilePicker, IconButton, ImageThumbnail, useAriaMobileSheetDismiss, useMobileLayout } from "@/shared/ui"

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

type ImportSurfaceProps = PropsWithChildren<{
  mobile: boolean
  open: boolean
  saving: boolean
  canDismissOutside: boolean
  dialogRef: (element: HTMLElement | null) => void
  onOpenChange: (open: boolean) => void
  onExitComplete: () => void
}>

function ImportSurface({ mobile, open, saving, canDismissOutside, dialogRef, onOpenChange,
  onExitComplete, children }: ImportSurfaceProps) {
  if (mobile) {
    const closePolicy = saving ? "locked" : canDismissOutside ? "allowed" : "outside-blocked"
    return <AriaMobileSheet className="project-import-sheet" isOpen={open}
      onOpenChange={onOpenChange} closePolicy={closePolicy} onExitComplete={onExitComplete}>
      <SheetContent ref={dialogRef}>
        <div className="project-import-layout">{children}</div>
      </SheetContent>
    </AriaMobileSheet>
  }

  return <ModalOverlay className="project-import-overlay" isOpen={open} isDismissable={canDismissOutside}
    isKeyboardDismissDisabled={saving} onOpenChange={onOpenChange}>
    <Modal className="project-import">
      <Dialog ref={dialogRef} className="project-import-dialog">{children}</Dialog>
    </Modal>
  </ModalOverlay>
}

type ImportCloseProps = { saving: boolean; close: () => void }

function ImportClose({ saving, close }: ImportCloseProps) {
  const dismiss = useAriaMobileSheetDismiss() ?? close
  return (
    <IconButton className="project-import-close" aria-label="프로젝트 불러오기 닫기"
      autoFocus isDisabled={saving} onPress={dismiss}>
      <X aria-hidden="true" />
    </IconButton>
  )
}

export function ProjectImport() {
  const { status, fileIssue, filename, canConfirm, canDismissOutside, preview, inspect, confirm, reset } = useProjectImport()
  const dialog = useRef<HTMLElement>(null)
  const restoredProject = useRef<string>(null)
  const resetAfterExit = useRef<() => void>(null)
  const [open, setOpen] = useState(false)
  const mobile = useMobileLayout()
  const navigate = useNavigate()
  const reading = status === "reading"
  const preparingPreview = status === "preparing-preview"
  const saving = status === "saving"
  const saveFailed = status === "failed"
  const busy = reading || saving
  const fileError = fileIssue && fileErrors[fileIssue]

  const bindDialog = useCallback((element: HTMLElement | null) => {
    dialog.current = element
    if (!element) {
      resetAfterExit.current?.()
      resetAfterExit.current = null
    }
  }, [])

  function close() {
    if (saving) return
    if (!mobile) resetAfterExit.current = reset
    setOpen(false)
  }

  function changeOpen(next: boolean) {
    if (!next) close()
  }

  function pick(files: readonly File[]) {
    const file = files[0]
    if (!file) return
    resetAfterExit.current = null
    dialog.current?.focus({ preventScroll: true })
    setOpen(true)
    void inspect(file)
  }

  async function restore() {
    const id = await confirm()
    if (!id) return
    if (!mobile) {
      await navigate(`/projects/${id}`)
      return
    }
    restoredProject.current = id
    setOpen(false)
  }

  function finishMobileExit() {
    const id = restoredProject.current
    restoredProject.current = null
    reset()
    if (id) void navigate(`/projects/${id}`)
  }

  return (
    <>
      <FilePicker className="projects-action" accept={archiveTypes} label="ZIP 불러오기" onPick={pick}>
        <Upload aria-hidden="true" />
        <span className="projects-action-label">ZIP 불러오기</span>
      </FilePicker>
      <ImportSurface mobile={mobile} open={open} saving={saving} canDismissOutside={canDismissOutside}
        dialogRef={bindDialog} onOpenChange={changeOpen} onExitComplete={finishMobileExit}>
        <header className="project-import-heading">
          <Heading slot="title">프로젝트 불러오기</Heading>
          <ImportClose saving={saving} close={close} />
        </header>
        <div className="project-import-body">
          <p className="project-import-filename">{filename}</p>
          <div className="canvas-preview-tile project-import-preview">
            {(reading || preparingPreview) && (
              <span aria-hidden="true"><LoaderCircle className="status-progress" /></span>
            )}
            {fileError && <FilePicker className="project-import-reselect" accept={archiveTypes}
              label="ZIP 파일 다시 선택" onPick={pick}><Upload aria-hidden="true" /></FilePicker>}
            {canConfirm && <ImageThumbnail original={preview} alt="프로젝트 캔버스 미리보기" />}
          </div>
          <div className="project-import-status">
            {busy && <p role="status">{saving && <LoaderCircle className="status-progress" aria-hidden="true" />}
              {saving ? "프로젝트를 저장하는 중입니다." : "파일을 확인하는 중입니다."}
            </p>}
            {preparingPreview && <p role="status">미리보기를 준비하는 중입니다.</p>}
            {fileError && <p role="alert"><CircleAlert aria-hidden="true" />{fileError}</p>}
            {saveFailed && <p role="alert"><CircleAlert aria-hidden="true" />프로젝트를 저장하지 못했습니다.</p>}
          </div>
        </div>
        <footer className="project-import-actions">
          <Button type="button" isDisabled={saving} onPress={close}>취소</Button>
          <Button className="project-import-confirm" type="button" isDisabled={!canConfirm} isPending={saving}
            aria-label={saveFailed ? "프로젝트 저장 다시 시도" : undefined} onPress={() => void restore()}>
            {saveFailed ? <RotateCw aria-hidden="true" /> : "불러오기"}
          </Button>
        </footer>
      </ImportSurface>
    </>
  )
}
