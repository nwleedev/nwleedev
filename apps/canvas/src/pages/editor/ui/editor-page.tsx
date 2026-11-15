import type { ProjectDocument } from "@/entities/project"
import { Editor } from "@/widgets/editor-canvas"

type Props = { document: ProjectDocument }

export function EditorPage({ document }: Props) {
  return (
    <main className="editor-page">
      <Editor document={document} />
    </main>
  )
}
