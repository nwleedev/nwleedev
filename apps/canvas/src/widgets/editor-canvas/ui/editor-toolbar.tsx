import { House } from "lucide-react"
import type { ReactNode } from "react"
import { Link } from "react-router"

type EditorToolbarProps = { children: ReactNode }

export function EditorToolbar({ children }: EditorToolbarProps) {
  return (
    <div className="editor-header-tools">
      <Link to="/" aria-label="프로젝트 목록" title="프로젝트 목록">
        <House className="editor-home-icon" aria-hidden="true" />
      </Link>
      <span className="editor-header-divider" aria-hidden="true" />
      <div className="editor-tools">{children}</div>
    </div>
  )
}
