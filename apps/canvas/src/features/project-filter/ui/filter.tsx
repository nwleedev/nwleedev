import { ListFilter, X } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Dialog, DialogTrigger } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { Input } from "react-aria-components/Input"
import { Popover } from "react-aria-components/Popover"
import { useCallback, useEffectEvent, useId, useLayoutEffect, useRef, useState, type Ref } from "react"

import type { ProjectSortOrder } from "@/entities/project"
import { Choice, LabeledTextField, observeSheetViewport, SheetHandle, useMobileLayout } from "@/shared/ui"

import { defaultCriteria, type FilterCriteria } from "../model/filter"
import "./filter.css"

const sortOptions = {
  recent: "최신 업데이트순",
  created: "생성 날짜순",
  name: "이름순",
} satisfies Record<ProjectSortOrder, string>

type ProjectFilterProps = {
  applied: FilterCriteria
  onApply: (criteria: FilterCriteria) => void
  triggerRef: Ref<HTMLButtonElement>
}

type FilterFormProps = Omit<ProjectFilterProps, "triggerRef"> & { mobile: boolean; close: () => void }

function FilterForm({ applied, onApply, mobile, close }: FilterFormProps) {
  const [draft, setDraft] = useState(applied)
  const title = useRef<HTMLHeadingElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  const focusOnOpen = useEffectEvent(() => {
    const first = mobile ? title.current : search.current
    first?.focus({ preventScroll: true })
  })
  useLayoutEffect(() => {
    focusOnOpen()
  }, [])
  useLayoutEffect(() => {
    const button = closeButton.current
    if (!mobile && button?.ownerDocument.activeElement === button) search.current?.focus({ preventScroll: true })
  }, [mobile])

  return (
    <form className="project-filter-form" action={() => {
      onApply({ ...draft, query: draft.query.trim() })
      close()
    }}>
      <header className="project-filter-heading">
        <Heading ref={title} slot="title" tabIndex={-1}>프로젝트 필터</Heading>
        <Button ref={closeButton} type="button" className="project-filter-close" aria-label="필터 닫기" onPress={close}>
          <X aria-hidden="true" />
        </Button>
      </header>
      <div className="project-filter-fields">
        <LabeledTextField label="프로젝트 이름" className="project-filter-search" value={draft.query}
          onChange={(query) => setDraft((current) => ({ ...current, query }))}>
          <Input ref={search} className="control-field" type="search" autoComplete="off" placeholder="이름 검색" />
        </LabeledTextField>
        <Choice label="정렬" value={draft.order} options={sortOptions}
          onChange={(order) => setDraft((current) => ({ ...current, order }))} />
      </div>
      <footer className="project-filter-actions">
        <Button type="button" onPress={() => setDraft(defaultCriteria)}>초기화</Button>
        <Button type="submit" className="project-filter-apply">확인</Button>
      </footer>
    </form>
  )
}

export function ProjectFilter({ applied, onApply, triggerRef }: ProjectFilterProps) {
  const statusId = useId()
  const mobile = useMobileLayout()
  const [surface, setSurface] = useState<HTMLElement | null>(null)
  const [expanded, setExpanded] = useState(false)
  const sheet = useRef<HTMLElement>(null)
  const filtered = Boolean(applied.query) || applied.order !== defaultCriteria.order
  const bindSurface = useCallback((element: HTMLElement | null) => {
    sheet.current = element
    setSurface(element)
    if (!element) setExpanded(false)
  }, [])

  function closeFilter(close: () => void) {
    setExpanded(false)
    close()
  }

  useLayoutEffect(() => {
    if (mobile) return observeSheetViewport(surface)
  }, [mobile, surface])

  return (
    <DialogTrigger>
      <Button type="button" ref={triggerRef} className="projects-action project-filter-trigger"
        aria-label="필터" aria-describedby={filtered ? statusId : undefined}>
        <ListFilter aria-hidden="true" />
        <span className="projects-action-label">필터</span>
        {filtered && <>
          <span className="project-filter-indicator" aria-hidden="true" />
          <span id={statusId} hidden>프로젝트 필터 적용됨</span>
        </>}
      </Button>
      <Popover ref={bindSurface} className="project-filter draggable-sheet" placement="bottom end"
        data-expanded={mobile ? expanded : undefined} data-viewport-sheet={mobile ? "" : undefined}
        onOpenChange={(open) => {
          if (!open) setExpanded(false)
        }} shouldCloseOnInteractOutside={() => !mobile}>
        <Dialog className="project-filter-dialog">
          {({ close }) => <>
            {mobile && <SheetHandle sheet={sheet} expanded={expanded} onExpandedChange={setExpanded}
              expandLabel="필터 시트 전체 화면으로 펼치기" collapseLabel="필터 시트 접기"
              onDismiss={() => closeFilter(close)} />}
            <FilterForm applied={applied} onApply={onApply} mobile={mobile}
              close={() => closeFilter(close)} />
          </>}
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}
