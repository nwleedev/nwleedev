import { ArrowLeft } from "lucide-react"
import type { ReactNode } from "react"
import { Link } from "react-router"

type EditorToolbarProps = { children?: ReactNode }

export function EditorToolbar({ children }: EditorToolbarProps) {
  return (
    <div className="editor-header-tools">
      <Link to="/" aria-label="프로젝트 목록" title="프로젝트 목록">
        <ArrowLeft className="editor-back-icon" aria-hidden="true" />
      </Link>
      {children}
    </div>
  )
}
