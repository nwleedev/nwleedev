import type { ReactNode } from "react"
import { Link } from "react-router"

export function EditorHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="editor-header">
      <div className="editor-document">
        <Link to="/">프로젝트 목록</Link>
        <h1>{title}</h1>
      </div>
      {children}
    </header>
  )
}
