import type { ReactNode } from "react"

type EditorPageProps = { children: ReactNode }

export function EditorPage({ children }: EditorPageProps) {
  return <main className="editor-page">{children}</main>
}
