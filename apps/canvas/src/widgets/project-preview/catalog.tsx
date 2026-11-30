import { Image, Layers2 } from "lucide-react"
import { useRef, useState, type ReactNode } from "react"
import { Button } from "react-aria-components/Button"

import { defaultCriteria, filterProjects, ProjectFilter } from "@/features/project-filter"

import { ProjectList, type ProjectCard } from "./project-list"
import "./catalog.css"

type ProjectCatalogProps = { projects: readonly ProjectCard[]; children: ReactNode }

export function ProjectHeading() {
  return (
    <div className="projects-heading">
      <span aria-hidden="true"><Layers2 /></span>
      <h1>프로젝트</h1>
    </div>
  )
}

export function ProjectCatalog({ projects, children }: ProjectCatalogProps) {
  const [applied, setApplied] = useState(defaultCriteria)
  const filterTrigger = useRef<HTMLButtonElement>(null)
  const visible = filterProjects(projects, applied)
  const hasSavedProjects = projects.length > 0

  function resetFilter() {
    setApplied(defaultCriteria)
    filterTrigger.current?.focus()
  }

  return (
    <>
      <header className="projects-header">
        <ProjectHeading />
        <div className="projects-actions" role="group" aria-label="목록 조작">
          <ProjectFilter applied={applied} onApply={setApplied} triggerRef={filterTrigger} />
          {children}
        </div>
      </header>
      <section className="projects-content" aria-label="저장된 프로젝트">
        {hasSavedProjects && <p className="projects-count" role="status">{visible.length}개</p>}
        {visible.length > 0 ? <ProjectList projects={visible} /> : (
          <div className="projects-list-status">
            <Image aria-hidden="true" />
            {hasSavedProjects ? (
              <>
                <p role="status">검색 조건과 일치하는 프로젝트가 없습니다.</p>
                <Button type="button" className="projects-action projects-reset" onPress={resetFilter}>필터 초기화</Button>
              </>
            ) : <p role="status">저장된 프로젝트가 없습니다.</p>}
          </div>
        )}
      </section>
    </>
  )
}
