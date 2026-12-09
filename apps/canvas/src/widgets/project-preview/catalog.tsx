import { Image, Layers2 } from "lucide-react"
import { createContext, useContext, useRef, useState, type PropsWithChildren, type RefObject } from "react"
import { Button } from "react-aria-components/Button"

import { defaultCriteria, filterProjects, ProjectFilter, type FilterCriteria } from "@/features/project-filter"

import { ProjectList, type ProjectCard } from "./project-list"
import "./catalog.css"

type CatalogFilter = {
  applied: FilterCriteria
  apply: (criteria: FilterCriteria) => void
  reset: () => void
  trigger: RefObject<HTMLButtonElement | null>
}

const CatalogFilterContext = createContext<CatalogFilter | null>(null)

function useCatalogFilter() {
  const filter = useContext(CatalogFilterContext)
  if (!filter) throw new Error("Project catalog is missing")
  return filter
}

export function ProjectHeading() {
  return (
    <div className="projects-heading">
      <span aria-hidden="true"><Layers2 /></span>
      <h1>프로젝트</h1>
    </div>
  )
}

export function ProjectCatalog({ children }: PropsWithChildren) {
  const [applied, setApplied] = useState(defaultCriteria)
  const trigger = useRef<HTMLButtonElement>(null)

  function apply(criteria: FilterCriteria) {
    setApplied((current) => {
      if ((current.query === criteria.query) && (current.order === criteria.order)) return current
      return criteria
    })
  }

  function reset() {
    apply(defaultCriteria)
    trigger.current?.focus()
  }

  return <CatalogFilterContext value={{ applied, apply, reset, trigger }}>{children}</CatalogFilterContext>
}

export function ProjectCatalogHeader({ children }: PropsWithChildren) {
  const { applied, apply, trigger } = useCatalogFilter()
  return (
    <header className="projects-header">
      <ProjectHeading />
      <div className="projects-actions" role="group" aria-label="목록 조작">
        <ProjectFilter applied={applied} onApply={apply} triggerRef={trigger} />
        {children}
      </div>
    </header>
  )
}

type ProjectCatalogResultsProps = { projects: readonly ProjectCard[] }

export function ProjectCatalogResults({ projects }: ProjectCatalogResultsProps) {
  const { applied, reset } = useCatalogFilter()
  const visible = filterProjects(projects, applied)
  const hasSavedProjects = projects.length > 0

  return (
    <>
      {hasSavedProjects && <p className="projects-count" role="status">{visible.length}개</p>}
      {visible.length > 0 ? <ProjectList projects={visible} /> : (
        <div className="projects-list-status">
          <Image aria-hidden="true" />
          {hasSavedProjects ? (
            <>
              <p role="status">검색 조건과 일치하는 프로젝트가 없습니다.</p>
              <Button type="button" className="projects-action projects-reset" onPress={reset}>필터 초기화</Button>
            </>
          ) : <p role="status">저장된 프로젝트가 없습니다.</p>}
        </div>
      )}
    </>
  )
}
