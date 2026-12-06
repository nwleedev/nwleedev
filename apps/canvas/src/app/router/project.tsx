import { useLoaderData } from "react-router"

import type { ProjectDocument } from "@/entities/project"
import { EditorPage } from "@/pages/editor"
import { Editor } from "@/widgets/editor-canvas"

import { ArchiveDownloadProvider } from "../composition/archive/archive-download-provider"
import { SelectionSampleProvider } from "../composition/editor/selection-sample-provider"
import { ImageExportProvider } from "../composition/export/image-export-provider"
import { projects } from "../composition/storage/browser-projects"
import { ProjectEditorProvider } from "../composition/storage/project-editor-provider"
import { useProjectRevalidation } from "./use-project-revalidation"

export function Component() {
  const document = useLoaderData<ProjectDocument>()
  const { id } = document.project
  useProjectRevalidation(projects.subscribe, ({ projectId, revision }) =>
    projectId === id && revision > document.project.revision,
  )

  return (
    <ImageExportProvider>
      <ArchiveDownloadProvider projectId={id}>
        <ProjectEditorProvider key={id} projectId={id}>
          <EditorPage>
            <SelectionSampleProvider>
              <Editor document={document} />
            </SelectionSampleProvider>
          </EditorPage>
        </ProjectEditorProvider>
      </ArchiveDownloadProvider>
    </ImageExportProvider>
  )
}
