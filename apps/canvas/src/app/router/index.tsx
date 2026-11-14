import { createBrowserRouter, data, isRouteErrorResponse, Link, redirect, useFetcher, useLoaderData, useRouteError } from "react-router"

import { exportImages, requestBounds } from "@/features/export-image"
import { EditorPage } from "@/pages/editor"
import { ProjectsPage } from "@/pages/projects"

import { ArchiveDownloadProvider, ArchiveImportProvider } from "../composition/archive/archive-providers"
import { prepareThumbnail } from "../composition/export/prepare-export"
import { ImageExportProvider } from "../composition/export/image-export-provider"
import { projects } from "../composition/storage/browser-projects"
import { ProjectEditorProvider } from "../composition/storage/project-editor-provider"
import { useProjectRevalidation } from "./use-project-revalidation"

async function readEditorDocument(id: string | undefined) {
  const document = id ? await projects.readDocument(id) : undefined
  if (!document) throw data(null, { status: 404 })
  return document
}
const cardPreviewSize = 320

async function readCardPreview(id: string, signal: AbortSignal) {
  const saved = await projects.readDocument(id)
  if (!saved) return undefined
  const images = exportImages(saved)
  const bounds = requestBounds(images, 0)
  if (!bounds || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)) return undefined

  const scale = Math.min(1, cardPreviewSize / Math.max(bounds.width, bounds.height))
  const theme = getComputedStyle(document.documentElement)
  const { blob } = await prepareThumbnail({
    bounds,
    images,
    format: "png",
    quality: 1,
    ink: theme.getPropertyValue("--text").trim(),
    paper: theme.getPropertyValue("--surface").trim(),
  }, scale, signal)
  return blob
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
      <ProjectsPage
        projects={saved.map((project) => ({ ...project, href: `/projects/${project.id}` }))}
        readPreview={readCardPreview}
        onCreate={creating ? undefined : () => creation.submit(null, { method: "post" })}
        createFailed={!creating && creation.data?.failed === true}
      />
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
        <ProjectEditorProvider projectId={id}>
          <EditorPage key={id} document={document} />
        </ProjectEditorProvider>
      </ArchiveDownloadProvider>
    </ImageExportProvider>
  )
}

function PendingProjects() {
  return <p role="status">프로젝트를 불러오는 중입니다.</p>
}

function ProjectRouteError() {
  const error: unknown = useRouteError()
  const missing = isRouteErrorResponse(error) && error.status === 404

  return (
    <main>
      <h1>{missing ? "프로젝트를 찾을 수 없습니다." : "프로젝트를 불러오지 못했습니다."}</h1>
      <Link to="/">프로젝트 목록</Link>
    </main>
  )
}

export const router = createBrowserRouter([
  {
    path: "/",
    HydrateFallback: PendingProjects,
    ErrorBoundary: ProjectRouteError,
    children: [
      {
        index: true,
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
