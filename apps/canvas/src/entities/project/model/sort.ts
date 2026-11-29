import type { Project } from "./project"

export type ProjectSortOrder = "recent" | "created" | "name"

type SortableProject = Pick<Project, "createdAt" | "title">

const titleCollator = new Intl.Collator("ko-KR")

export function sortProjects<Entry extends SortableProject>(
  recentProjects: readonly Entry[],
  order: ProjectSortOrder,
): readonly Entry[] {
  if (order === "created") return [...recentProjects].sort(compareCreationDates)
  if (order === "name") return [...recentProjects].sort(compareTitles)
  return recentProjects
}

function compareCreationDates(left: SortableProject, right: SortableProject) {
  if (left.createdAt === undefined) return right.createdAt === undefined ? 0 : 1
  if (right.createdAt === undefined) return -1
  return left.createdAt - right.createdAt
}

function compareTitles(left: SortableProject, right: SortableProject) {
  return titleCollator.compare(left.title, right.title)
}
