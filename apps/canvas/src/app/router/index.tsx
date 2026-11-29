import { createBrowserRouter, data, isRouteErrorResponse, redirect, useFetcher, useLoaderData, useRevalidator, useRouteError } from "react-router"

import { EditorLoadError, EditorPage } from "@/pages/editor"
import { ProjectsError, ProjectsPage, ProjectsPending } from "@/pages/projects"
import { Editor } from "@/widgets/editor-canvas"

import { ArchiveDownloadProvider, ArchiveImportProvider } from "../composition/archive/archive-providers"
import { ProjectPreviewProvider } from "../composition/export/project-preview-provider"
import { ImageExportProvider } from "../composition/export/image-export-provider"
import { projects } from "../composition/storage/browser-projects"
import { ProjectEditorProvider } from "../composition/storage/project-editor-provider"
import { useProjectRevalidation } from "./use-project-revalidation"

async function readEditorDocument(id: string | undefined) {
  const document = id ? await projects.readDocument(id) : undefined
  if (!document) throw data(null, { status: 404 })
  return document
}
function ProjectListRoute() {
  const saved = useLoaderData<typeof projects.list>()
  useProjectRevalidation(projects.subscribe, ({ projectId, revision }) => {
    const project = saved.find(({ id }) => id === projectId)
    return project === undefined || revision > project.revision
  })
  const creation = useFetcher<{ failed: true }>()
  const creating = creation.state !== "idle"

  return (
    <ArchiveImportProvider>
      <ProjectPreviewProvider>
        <ProjectsPage
          projects={saved.map((project) => ({ ...project, href: `/projects/${project.id}` }))}
          onCreate={creating ? undefined : () => creation.submit(null, { method: "post" })}
          createFailed={!creating && creation.data?.failed === true}
        />
      </ProjectPreviewProvider>
    </ArchiveImportProvider>
  )
}

function ProjectRoute() {
  const document = useLoaderData() as Awaited<ReturnType<typeof readEditorDocument>>
  const { id } = document.project
  useProjectRevalidation(projects.subscribe, ({ projectId, revision }) =>
    projectId === id && revision > document.project.revision,
  )

  return (
    <ImageExportProvider>
      <ArchiveDownloadProvider projectId={id}>
        <ProjectEditorProvider key={id} projectId={id}>
          <EditorPage>
            <Editor document={document} />
          </EditorPage>
        </ProjectEditorProvider>
      </ArchiveDownloadProvider>
    </ImageExportProvider>
  )
}

function ProjectRouteError() {
  const error: unknown = useRouteError()
  const missing = isRouteErrorResponse(error) && error.status === 404
  const { revalidate, state } = useRevalidator()
  return <EditorLoadError missing={missing} onRetry={() => void revalidate()} retrying={state === "loading"} />
}

export const router = createBrowserRouter([
  {
    path: "/",
    HydrateFallback: ProjectsPending,
    ErrorBoundary: ProjectRouteError,
    children: [
      {
        index: true,
        ErrorBoundary: ProjectsError,
        loader: projects.list,
        async action() {
          try {
            const project = await projects.create()
            return redirect(`/projects/${project.id}`)
          } catch {
            return data({ failed: true }, { status: 500 })
          }
        },
        Component: ProjectListRoute,
      },
      {
        path: "projects/:id",
        loader: ({ params }) => readEditorDocument(params.id),
        Component: ProjectRoute,
      },
    ],
  },
])
