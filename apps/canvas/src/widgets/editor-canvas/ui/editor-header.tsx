import { House } from "lucide-react"
import type { ReactNode, Ref } from "react"
import { Link } from "react-router"

type EditorHeaderProps = {
  title: string
  toolbar: ReactNode
  children: ReactNode
  titleAreaRef: Ref<HTMLDivElement>
}

export function EditorHeader({ title, toolbar, children, titleAreaRef }: EditorHeaderProps) {
  return (
    <header className="editor-header">
      <div className="editor-header-tools">
        <Link to="/" aria-label="프로젝트 목록" title="프로젝트 목록">
          <House className="editor-home-icon" aria-hidden="true" />
        </Link>
        <span className="editor-header-divider" aria-hidden="true" />
        <div className="editor-tools">{toolbar}</div>
      </div>
      <div className="editor-document" ref={titleAreaRef}>
        <h1>{title}</h1>
      </div>
      <div className="editor-file-actions" role="group" aria-label="파일 작업">
        {children}
      </div>
    </header>
  )
}
