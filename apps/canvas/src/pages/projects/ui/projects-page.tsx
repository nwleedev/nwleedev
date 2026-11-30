import { CircleAlert, Image as ImageIcon, LoaderCircle, Plus } from "lucide-react"
import { ProgressBar } from "react-aria-components/ProgressBar"
import { type PropsWithChildren, useState } from "react"
import { useRevalidator } from "react-router"

import { sortProjects, type Project, type ProjectSortOrder } from "@/entities/project"
import { ProjectImport } from "@/features/project-archive"
import { Choice, IconButton } from "@/shared/ui"
import { ProjectList, type ProjectCard } from "@/widgets/project-preview"

import "./projects-page.css"

const sortOptions = {
  recent: "최신 업데이트순",
  created: "생성 날짜순",
  name: "이름순",
} satisfies Record<ProjectSortOrder, string>

type ProjectForSorting = ProjectCard & Pick<Project, "createdAt">

type ProjectsPageProps = {
  projects: readonly ProjectForSorting[]
  onCreate?: () => void
  createFailed?: boolean
}

function ProjectsHeader({ children }: PropsWithChildren) {
  return (
    <header className="projects-header">
      <div className="projects-header-inner">
        <div className="projects-brand">
          <span aria-hidden="true"><ImageIcon /></span>
          <h1>프로젝트</h1>
        </div>
        {children}
      </div>
    </header>
  )
}

type ProjectsProgressProps = { label: string }

function ProjectsProgress({ label }: ProjectsProgressProps) {
  return (
    <ProgressBar className="projects-progress" aria-label={label} isIndeterminate render={(props) => <span {...props} />}>
      <LoaderCircle className="status-progress" aria-hidden="true" />
    </ProgressBar>
  )
}

export function ProjectsPending() {
  const label = "프로젝트를 불러오는 중입니다."
  return (
    <main className="projects">
      <ProjectsHeader />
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
      <ProjectsHeader />
      <div className="projects-content">
        <div className="projects-list-status" data-error>
          <CircleAlert aria-hidden="true" />
          <p role="alert">브라우저에 저장된 프로젝트를 불러오지 못했습니다.</p>
          <IconButton className="projects-retry" aria-label="다시 시도" onPress={() => void revalidate()} isPending={retrying}>
            {retrying && <ProjectsProgress label="프로젝트를 다시 불러오는 중입니다." />}
            다시 시도
          </IconButton>
        </div>
      </div>
    </main>
  )
}

export function ProjectsPage({ projects, onCreate, createFailed }: ProjectsPageProps) {
  const [sortOrder, setSortOrder] = useState<ProjectSortOrder>("recent")
  const sortedProjects = sortProjects(projects, sortOrder)
  const creating = onCreate === undefined

  return (
    <main className="projects">
      <ProjectsHeader>
        <div className="projects-actions">
          <IconButton className="projects-create" aria-label="새 프로젝트" onPress={onCreate} isPending={creating}>
            {creating
              ? <ProjectsProgress label="프로젝트를 생성하는 중입니다." />
              : <Plus aria-hidden="true" />}
            새 프로젝트
          </IconButton>
          <ProjectImport />
        </div>
      </ProjectsHeader>
      <section className="projects-content" aria-label="저장된 프로젝트">
        <div className="projects-list-header">
          <p>{projects.length > 0 && `${projects.length}개`}</p>
          <div className="projects-sort">
            <Choice label="정렬" value={sortOrder} options={sortOptions} onChange={setSortOrder} hideLabel />
          </div>
        </div>
        {sortedProjects.length > 0 ? <ProjectList projects={sortedProjects} /> : (
          <div className="projects-list-status" role="status">
            <ImageIcon aria-hidden="true" />
            <p>저장된 프로젝트가 없습니다.</p>
          </div>
        )}
      </section>
      <p className="projects-create-status" role="status">
        {createFailed && <><CircleAlert aria-hidden="true" />프로젝트를 저장하지 못했습니다. 다시 시도해 주세요.</>}
      </p>
    </main>
  )
}
