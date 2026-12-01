import { ChevronRight } from "lucide-react"
import { Link } from "react-router"

import type { Project } from "@/entities/project"

import { CardPreview } from "./card-preview"
import "./project-list.css"

export type ProjectCard = Pick<Project, "id" | "title" | "createdAt" | "updatedAt" | "revision"> & {
  href: string
}

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
})

type ProjectListProps = { projects: readonly ProjectCard[] }

export function ProjectList({ projects }: ProjectListProps) {
  return (
    <ul className="project-grid" aria-label="프로젝트 목록">
      {projects.map(({ id, href, title, updatedAt, revision }) => (
        <li key={id}>
          <Link className="project-card" to={href} aria-labelledby={`project-${id}-title`} aria-describedby={`project-${id}-time`}>
            <CardPreview id={id} revision={revision} />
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
