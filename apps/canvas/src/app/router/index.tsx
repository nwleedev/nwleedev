import { createBrowserRouter, data, isRouteErrorResponse, Link, redirect, useFetcher, useLoaderData, useNavigate, useRevalidator, useRouteError } from "react-router"
import { useCallback } from "react"

import type { MemoUpdate } from "@/entities/project"

import { exportImages, requestBounds } from "@/features/export-image"
import { EditorPage } from "@/pages/editor"
import { ProjectsPage } from "@/pages/projects"

import { prepareArchive } from "../composition/archive/prepare-archive"
import { readProjectArchive, UnsupportedArchiveVersion } from "../composition/archive/read-project"
import { prepareThumbnail } from "../composition/export/prepare-export"
import { ImageExportProvider } from "../composition/export/image-export-provider"
import { composeProjects } from "../composition/storage/projects"
import { useProjectRevalidation } from "./use-project-revalidation"

const projects = composeProjects()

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
  const navigate = useNavigate()
  const saved = useLoaderData<typeof projects.list>()
  useProjectRevalidation(projects.subscribe, ({ projectId, revision }) => {
    const project = saved.find(({ id }) => id === projectId)
    return project === undefined || revision > project.revision
  })
  const creation = useFetcher<{ failed: true }>()
  const creating = creation.state !== "idle"

  return (
    <ProjectsPage
      projects={saved.map((project) => ({ ...project, href: `/projects/${project.id}` }))}
      readPreview={readCardPreview}
      onCreate={creating ? undefined : () => creation.submit(null, { method: "post" })}
      createFailed={!creating && creation.data?.failed === true}
      readArchive={async (file, signal) => {
        try {
          return { project: await readProjectArchive(file, signal) }
        } catch (error) {
          if (error instanceof UnsupportedArchiveVersion) return { issue: "unsupported-version" }
          throw error
        }
      }}
      restore={async (document) => {
        await projects.addDocument(document)
        await navigate(`/projects/${document.project.id}`)
      }}
    />
  )
}

function ProjectRoute() {
  const { revalidate } = useRevalidator()
  const document = useLoaderData() as Awaited<ReturnType<typeof readEditorDocument>>
  const { id } = document.project
  const saveMemo = useCallback(async (update: MemoUpdate) => {
    await projects.saveMemoUpdate(id, update)
    await revalidate()
  }, [id, revalidate])
  useProjectRevalidation(projects.subscribe, ({ projectId, revision }) =>
    projectId === id && revision > document.project.revision,
  )

  async function commit(operation: Promise<unknown>) {
    await operation
    await revalidate()
  }
  return (
    <ImageExportProvider>
      <EditorPage
        key={id}
        document={document}
        saveMemo={saveMemo}
        readSavedRevision={async () => {
          const saved = await projects.read(id)
          if (!saved) throw data(null, { status: 404 })
          return saved.revision
        }}
        prepareArchive={async () => prepareArchive(await readEditorDocument(id))}
        addImage={(image) => commit(projects.addImage(id, { ...image, projectId: id }))}
        updatePlacement={(placementId, change) => commit(projects.updatePlacement(id, placementId, change))}
        addMemo={(placementId) => commit(projects.addMemo(id, placementId))}
        updateMemoSide={(memoId, side) => commit(projects.updateMemoSide(id, memoId, side))}
        updateMemoSize={(memoId, size) => commit(projects.updateMemoSize(id, memoId, size))}
      />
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
