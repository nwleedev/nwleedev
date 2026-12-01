import { createBrowserRouter, data, isRouteErrorResponse, Outlet, redirect, useActionData, useLoaderData, useNavigation, useRevalidator, useRouteError, useSubmit } from "react-router"

import { EditorPage } from "@/pages/editor"
import { ProjectsError, ProjectsLoading, ProjectsPage, ProjectsPending } from "@/pages/projects"
import { Editor, EditorLoadError } from "@/widgets/editor-canvas"
import { ProjectCatalogResults } from "@/widgets/project-preview"

import { ArchiveDownloadProvider, ArchiveImportProvider } from "../composition/archive/archive-providers"
import { SelectionSampleProvider } from "../composition/editor/selection-sample-provider"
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
function ProjectsLayout() {
  const submit = useSubmit()
  const creation = useActionData<typeof createProject>()
  const navigation = useNavigation()
  const creating = navigation.formMethod === "POST" && navigation.formAction === "/"

  return (
    <ArchiveImportProvider>
      <ProjectsPage
        onCreate={creating ? undefined : () => void submit(null, { method: "post", action: "/" })}
        createFailed={!creating && creation?.failed === true}
      >
        <Outlet />
      </ProjectsPage>
    </ArchiveImportProvider>
  )
}

async function createProject() {
  try {
    const project = await projects.create()
    return redirect(`/projects/${project.id}`)
  } catch {
    return data({ failed: true }, { status: 500 })
  }
}

function ProjectListRoute() {
  const saved = useLoaderData<typeof projects.list>()
  useProjectRevalidation(projects.subscribe, ({ projectId, revision }) => {
    const project = saved.find(({ id }) => id === projectId)
    return project === undefined || revision > project.revision
  })

  return (
    <ProjectPreviewProvider>
      <ProjectCatalogResults projects={saved.map((project) => ({ ...project, href: `/projects/${project.id}` }))} />
    </ProjectPreviewProvider>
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
            <SelectionSampleProvider>
              <Editor document={document} />
            </SelectionSampleProvider>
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
  return (
    <EditorPage>
      <EditorLoadError missing={missing} onRetry={() => void revalidate()} retrying={state === "loading"} />
    </EditorPage>
  )
}

export const router = createBrowserRouter([
  {
    HydrateFallback: ProjectsPending,
    ErrorBoundary: ProjectRouteError,
    children: [
      {
        path: "/",
        action: createProject,
        Component: ProjectsLayout,
        children: [
          {
            index: true,
            HydrateFallback: ProjectsLoading,
            ErrorBoundary: ProjectsError,
            loader: projects.list,
            Component: ProjectListRoute,
          },
        ],
      },
      {
        path: "projects/:id",
        loader: ({ params }) => readEditorDocument(params.id),
        Component: ProjectRoute,
      },
    ],
  },
])
