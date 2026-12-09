import { useEffect } from "react"
import { createBrowserRouter, data, isRouteErrorResponse, Outlet, redirect, useActionData, useLoaderData, useNavigation, useRevalidator, useRouteError, useSubmit } from "react-router"

import { EditorPage } from "@/pages/editor"
import { ProjectsError, ProjectsLoading, ProjectsPage, ProjectsPending } from "@/pages/projects"
import { ToastProvider, useMobileLayout, useToast } from "@/shared/ui"
import { EditorLoadError } from "@/widgets/editor-canvas"
import { ProjectCatalogResults } from "@/widgets/project-preview"

import { ArchiveImportProvider } from "../composition/archive/archive-import-provider"
import { ProjectPreviewProvider } from "../composition/export/project-preview-provider"
import { projects } from "../composition/storage/browser-projects"
import { useProjectRevalidation } from "./use-project-revalidation"

async function readEditorDocument(id: string | undefined) {
  const document = id ? await projects.readDocument(id) : undefined
  if (!document) throw data(null, { status: 404 })
  return document
}
function ProjectsLayout() {
  const mobile = useMobileLayout()

  return (
    <ToastProvider mobile={mobile}>
      <ProjectsRoute />
    </ToastProvider>
  )
}

function ProjectsRoute() {
  const submit = useSubmit()
  const creation = useActionData<typeof createProject>()
  const navigation = useNavigation()
  const showToast = useToast()
  const creating = navigation.formMethod === "POST" && navigation.formAction === "/"

  useEffect(() => {
    if (creation?.failed) showToast("프로젝트를 만들지 못했습니다. 다시 시도해 주세요.", "error")
  }, [creation, showToast])

  return (
    <ArchiveImportProvider>
      <ProjectsPage
        onCreate={creating ? undefined : () => void submit(null, { method: "post", action: "/" })}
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
        lazy: () => import("./project"),
      },
    ],
  },
])
