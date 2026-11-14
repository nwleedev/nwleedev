import type { ReactNode } from "react"
import { Link } from "react-router"

export function EditorHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="editor-header">
      <div className="editor-document">
        <Link to="/" aria-label="프로젝트 목록">
          <svg className="editor-back-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 5-7 7 7 7" />
          </svg>
          <span>프로젝트 목록</span>
        </Link>
        <h1>{title}</h1>
      </div>
      {children}
    </header>
  )
}
