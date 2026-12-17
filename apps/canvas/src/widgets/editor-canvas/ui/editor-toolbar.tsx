import { ArrowLeft } from "lucide-react"
import type { ReactNode } from "react"
import { Focusable } from "react-aria-components/Focusable"
import { Link } from "react-router"

import { Tooltip } from "@/shared/ui"

type EditorToolbarProps = { children?: ReactNode }

export function EditorToolbar({ children }: EditorToolbarProps) {
  return (
    <div className="editor-header-tools">
      <Tooltip label="프로젝트 목록" placement="bottom">
        <Focusable>
          <Link to="/" aria-label="프로젝트 목록">
            <ArrowLeft className="editor-back-icon" aria-hidden="true" />
          </Link>
        </Focusable>
      </Tooltip>
      {children}
    </div>
  )
}
