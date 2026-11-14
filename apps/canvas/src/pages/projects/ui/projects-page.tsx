import { IconButton } from "@/shared/ui"
import { Plus } from "lucide-react"

import { ProjectImport } from "@/features/project-archive"

import { ProjectList, type ProjectCard } from "@/widgets/project-preview"

import "./projects-page.css"

type Props = {
  projects?: readonly ProjectCard[]
  onCreate?: () => void
  createFailed?: boolean
}

export function ProjectsPage({ projects = [], onCreate, createFailed }: Props) {
  return (
    <>
      <header className="projects-header">
        <span className="projects-logo" aria-hidden="true" />
        <div className="projects-actions">
          <IconButton type="button" className="projects-create" aria-label="새 프로젝트" onPress={onCreate} isDisabled={!onCreate}>
            <Plus aria-hidden="true" />
          </IconButton>
          <ProjectImport />
        </div>
      </header>
      <main className="projects">
        <h1>이 브라우저의 프로젝트</h1>
        {createFailed && <p role="alert">프로젝트를 만들지 못했습니다. 다시 시도해 주세요.</p>}
        <ProjectList projects={projects} />
      </main>
    </>
  )
}
