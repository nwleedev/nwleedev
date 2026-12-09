import { sortProjects, type Project, type ProjectSortOrder } from "@/entities/project"

export type FilterCriteria = {
  query: string
  order: ProjectSortOrder
}

export const defaultCriteria: Readonly<FilterCriteria> = { query: "", order: "recent" }

export function filterProjects<Entry extends Pick<Project, "title" | "createdAt">>(
  projects: readonly Entry[],
  { query, order }: FilterCriteria,
): readonly Entry[] {
  const search = query.toLocaleLowerCase("ko-KR")
  const matches = search ? projects.filter(({ title }) => title.toLocaleLowerCase("ko-KR").includes(search)) : projects
  return sortProjects(matches, order)
}
