import { useState } from "react"

import { sortProjects, type Project, type ProjectSortOrder } from "@/entities/project"
import { Choice, IconButton } from "@/shared/ui"
import { Plus } from "lucide-react"

import { ProjectImport } from "@/features/project-archive"

import { ProjectList, type ProjectCard } from "@/widgets/project-preview"

import "./projects-page.css"

const sortOptions = {
  recent: "최신 업데이트순",
  created: "생성 날짜순",
  name: "이름순",
} satisfies Record<ProjectSortOrder, string>

type ProjectForSorting = ProjectCard & Pick<Project, "createdAt">

type ProjectsPageProps = {
  projects?: readonly ProjectForSorting[]
  onCreate?: () => void
  createFailed?: boolean
}

export function ProjectsPage({ projects = [], onCreate, createFailed }: ProjectsPageProps) {
  const [sortOrder, setSortOrder] = useState<ProjectSortOrder>("recent")
  const sortedProjects = sortProjects(projects, sortOrder)

  return (
    <>
      <header className="projects-header">
        <div className="projects-actions">
          <IconButton type="button" className="projects-create" aria-label="새 프로젝트" onPress={onCreate} isDisabled={!onCreate}>
            <Plus aria-hidden="true" />
          </IconButton>
          <ProjectImport />
        </div>
        <Choice label="정렬" value={sortOrder} options={sortOptions} onChange={setSortOrder} hideLabel />
      </header>
      <main className="projects">
        <h1>이 브라우저의 프로젝트</h1>
        {createFailed && <p role="alert">프로젝트를 만들지 못했습니다. 다시 시도해 주세요.</p>}
        <ProjectList projects={sortedProjects} />
      </main>
    </>
  )
}
