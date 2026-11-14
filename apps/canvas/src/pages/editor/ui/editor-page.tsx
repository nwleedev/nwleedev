import type { ProjectDocument } from "@/entities/project"
import { Editor } from "@/widgets/editor-canvas"

export function EditorPage({ document }: { document: ProjectDocument }) {
  return (
    <main className="editor-page">
      <Editor document={document} />
    </main>
  )
}
