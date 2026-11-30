import { ChevronRight } from "lucide-react"
import { Link } from "react-router"

import { CardPreview } from "./card-preview"
import "./project-list.css"

export type ProjectCard = {
  id: string
  href: string
  title: string
  updatedAt: number
  revision: number
}

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
})

type ProjectListProps = { projects: readonly ProjectCard[] }

export function ProjectList({ projects }: ProjectListProps) {
  return projects.length === 0 ? (
    <p className="projects-empty">저장된 프로젝트가 없습니다.</p>
  ) : (
    <ul className="project-grid">
      {projects.map(({ id, href, title, updatedAt, revision }) => (
        <li key={id}>
          <Link className="project-card" to={href} aria-labelledby={`project-${id}-title`} aria-describedby={`project-${id}-time`}>
            <CardPreview key={revision} id={id} />
            <div className="project-card-details">
              <div>
                <h2 id={`project-${id}-title`}>{title}</h2>
                <time id={`project-${id}-time`} dateTime={new Date(updatedAt).toISOString()}>{dateFormat.format(updatedAt)}</time>
              </div>
              <ChevronRight className="project-card-arrow" aria-hidden="true" />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
