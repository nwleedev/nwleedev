import { ChevronLeft } from "lucide-react"
import type { ReactNode, Ref } from "react"
import { Link } from "react-router"

type Props = { title: string; children: ReactNode; titleAreaRef: Ref<HTMLDivElement> }

export function EditorHeader({ title, children, titleAreaRef }: Props) {
  return (
    <header className="editor-header">
      <div className="editor-document" ref={titleAreaRef}>
        <Link to="/" aria-label="프로젝트 목록" title="프로젝트 목록">
          <ChevronLeft className="editor-back-icon" aria-hidden="true" />
        </Link>
        <h1>{title}</h1>
      </div>
      {children}
    </header>
  )
}
