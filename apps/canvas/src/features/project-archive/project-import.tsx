import { FolderInput } from "lucide-react"
import { Dialog } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { Modal, ModalOverlay } from "react-aria-components/Modal"
import { Button } from "react-aria-components/Button"

import { BlobImage, FilePicker } from "@/shared/ui"

import { useProjectImport } from "./model/use-project-import"
import "./project-import.css"

export function ProjectImport() {
  const { status, filename, hasProject, original, inspect, confirm, reset } = useProjectImport()

  return (
    <>
      <FilePicker accept={[".zip", "application/zip"]} label="불러오기" onPick={(files) => {
        const file = files[0]
        if (file) void inspect(file)
      }}>
        <FolderInput aria-hidden="true" />
      </FilePicker>
      <ModalOverlay className="project-import-overlay" isOpen={status !== undefined}
        isKeyboardDismissDisabled={status === "saving"} onOpenChange={(open) => {
          if (!open) reset()
        }}>
        <Modal className="project-import">
          <Dialog>
            <Heading slot="title">프로젝트 불러오기</Heading>
            <p>{filename}</p>
            {status === "reading" && <p role="status">파일을 확인하는 중입니다.</p>}
            {status === "invalid" && <p role="alert">편집 파일을 읽을 수 없습니다.</p>}
            {status === "unsupported-version" && <p role="alert">이 버전의 편집 파일은 열 수 없습니다.</p>}
            {status === "failed" && <p role="alert">프로젝트를 저장하지 못했습니다. 다시 시도해 주세요.</p>}
            {hasProject && (
              <div className="project-preview">
                {original ? <BlobImage original={original} alt="프로젝트 대표 이미지" /> : <span>빈 캔버스</span>}
              </div>
            )}
            <div className="project-import-actions">
              <Button type="button" isDisabled={status === "saving"} onPress={reset}>취소</Button>
              <Button type="button" isDisabled={!hasProject || status === "saving"} onPress={() => void confirm()}>불러오기</Button>
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  )
}
