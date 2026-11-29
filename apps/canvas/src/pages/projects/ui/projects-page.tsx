import { useState } from "react"

import type { Project } from "@/entities/project"
import { Choice, IconButton } from "@/shared/ui"
import { Plus } from "lucide-react"

import { ProjectImport } from "@/features/project-archive"

import { ProjectList, type ProjectCard } from "@/widgets/project-preview"

import "./projects-page.css"

const sortOptions = {
  recent: "최신 업데이트순",
  created: "생성 날짜순",
  name: "이름순",
} as const

type ProjectSortOrder = keyof typeof sortOptions

type ProjectForSorting = ProjectCard & Pick<Project, "createdAt">

type ProjectsPageProps = {
  projects?: readonly ProjectForSorting[]
  onCreate?: () => void
  createFailed?: boolean
}

const titleCollator = new Intl.Collator("ko-KR")

export function ProjectsPage({ projects = [], onCreate, createFailed }: ProjectsPageProps) {
  const [sortOrder, setSortOrder] = useState<ProjectSortOrder>("recent")

  let sortedProjects = projects
  if (sortOrder === "created") {
    sortedProjects = [...projects].sort(compareCreatedAt)
  } else if (sortOrder === "name") {
    sortedProjects = [...projects].sort((left, right) => titleCollator.compare(left.title, right.title))
  }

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

function compareCreatedAt(left: ProjectForSorting, right: ProjectForSorting) {
  if (left.createdAt === undefined && right.createdAt !== undefined) return 1
  if (left.createdAt !== undefined && right.createdAt === undefined) return -1
  if (left.createdAt === undefined || right.createdAt === undefined) return 0
  return left.createdAt - right.createdAt
}
