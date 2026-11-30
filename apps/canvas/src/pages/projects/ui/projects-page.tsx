import { CircleAlert, LoaderCircle, Plus } from "lucide-react"
import { useSlottedContext } from "react-aria-components"
import { ProgressBarContext } from "react-aria-components/ProgressBar"
import { useRevalidator } from "react-router"

import { ProjectImport } from "@/features/project-archive"
import { IconButton } from "@/shared/ui"
import { ProjectCatalog, ProjectHeading, type ProjectCard } from "@/widgets/project-preview"

import "./projects-page.css"

type ProjectsPageProps = {
  projects: readonly ProjectCard[]
  onCreate?: () => void
  createFailed?: boolean
}

type ProjectsProgressProps = { label: string }

function ProjectsProgress({ label }: ProjectsProgressProps) {
  const progress = useSlottedContext(ProgressBarContext)

  return (
    <span id={progress?.id} className="projects-progress" role="progressbar" aria-label={label}>
      <LoaderCircle className="status-progress" aria-hidden="true" />
    </span>
  )
}

export function ProjectsPending() {
  const label = "프로젝트를 불러오는 중입니다."
  return (
    <main className="projects">
      <header className="projects-header"><ProjectHeading /></header>
      <div className="projects-content">
        <div className="projects-list-status">
          <ProjectsProgress label={label} />
          <p aria-hidden="true">{label}</p>
        </div>
      </div>
    </main>
  )
}

export function ProjectsError() {
  const { revalidate, state } = useRevalidator()
  const retrying = state === "loading"

  return (
    <main className="projects">
      <header className="projects-header"><ProjectHeading /></header>
      <div className="projects-content">
        <div className="projects-list-status" data-error>
          <CircleAlert aria-hidden="true" />
          <p role="alert">브라우저에 저장된 프로젝트를 불러오지 못했습니다.</p>
          <IconButton className="projects-action projects-reset" aria-label="다시 시도" onPress={() => void revalidate()} isPending={retrying}>
            {retrying && <ProjectsProgress label="프로젝트를 다시 불러오는 중입니다." />}
            다시 시도
          </IconButton>
        </div>
      </div>
    </main>
  )
}

export function ProjectsPage({ projects, onCreate, createFailed }: ProjectsPageProps) {
  const creating = onCreate === undefined

  return (
    <main className="projects">
      <ProjectCatalog projects={projects}>
        <ProjectImport />
        <IconButton className="projects-action projects-create" aria-label="새 프로젝트"
          onPress={onCreate} isPending={creating}>
          {creating
            ? <ProjectsProgress label="프로젝트를 생성하는 중입니다." />
            : <Plus aria-hidden="true" />}
          <span className="projects-action-label">새 프로젝트</span>
        </IconButton>
      </ProjectCatalog>
      <p className="projects-create-status" role="status">
        {createFailed && <><CircleAlert aria-hidden="true" />프로젝트를 저장하지 못했습니다. 다시 시도해 주세요.</>}
      </p>
    </main>
  )
}
