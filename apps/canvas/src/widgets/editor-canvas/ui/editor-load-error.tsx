import { CircleAlert, LoaderCircle } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Link } from "react-router"

import { EditorToolbar } from "./editor-toolbar"
import "./editor.css"

type EditorLoadErrorProps = {
  missing: boolean
  retrying: boolean
  onRetry: () => void
}

export function EditorLoadError({ missing, onRetry, retrying }: EditorLoadErrorProps) {
  return (
    <>
      <header className="editor-header">
        <EditorToolbar />
      </header>
      <div className="editor-canvas editor-load-error" role="region" aria-label="캔버스">
        <div className="editor-load-content">
          <div className="editor-load-message" role="alert">
            <CircleAlert aria-hidden="true" />
            <h1>{missing ? "프로젝트를 찾을 수 없습니다." : "프로젝트를 열지 못했습니다."}</h1>
          </div>
          <div className="editor-load-actions">
            <Button className="editor-load-retry" type="button" isPending={retrying} onPress={onRetry}>
              <span>다시 열기</span>
              {retrying && <LoaderCircle className="status-progress" aria-hidden="true" />}
            </Button>
            <Link to="/">목록으로 돌아가기</Link>
          </div>
        </div>
      </div>
    </>
  )
}
