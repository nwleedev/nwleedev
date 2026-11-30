import { Archive, Check, CircleAlert, Ellipsis, LoaderCircle } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Menu, MenuItem, MenuTrigger } from "react-aria-components/Menu"
import { Popover } from "react-aria-components/Popover"
import { Tooltip, TooltipTrigger } from "react-aria-components/Tooltip"
import { useEffect, useRef, useState, type RefObject } from "react"

import { downloadBlob, downloadName } from "@/shared/download"

import { usePrepareArchive } from "./archive-context"
import { ArchiveLimitExceeded, maxOriginals, OriginalCountExceeded } from "./model/limits"
import "./project-download.css"

type ProjectDownloadProps = {
  beforeDownload: () => Promise<unknown>
  menuAnchor?: RefObject<HTMLElement | null>
}

type DownloadStatus = "idle" | "pending" | "failed" | "too-many-images" | "limit-exceeded" | "requested"
type MenuEdge = "start" | "end"

const downloadErrors = {
  failed: "편집용 ZIP을 저장하지 못했습니다.",
  "too-many-images": `편집용 ZIP에는 원본 이미지를 최대 ${maxOriginals}장까지 담을 수 있습니다.`,
  "limit-exceeded": "편집용 ZIP의 파일 용량 또는 원본 이미지 픽셀 수가 한도를 넘었습니다.",
}

const downloadNoticeDuration = 2400
const menuViewportPadding = 8
const archiveLabel = "편집용 ZIP 저장"

function getViewportCenter() {
  const viewport = window.visualViewport
  return (viewport?.offsetLeft ?? 0) + ((viewport?.width ?? window.innerWidth) / 2)
}

function getMenuEdge(bounds: DOMRectReadOnly, viewportCenter: number): MenuEdge {
  return (bounds.left + (bounds.width / 2)) < viewportCenter ? "start" : "end"
}

export function ProjectDownload({ beforeDownload, menuAnchor }: ProjectDownloadProps) {
  const prepare = usePrepareArchive()
  const trigger = useRef<HTMLButtonElement>(null)
  const [status, setStatus] = useState<DownloadStatus>("idle")
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuEdge, setMenuEdge] = useState<MenuEdge>("end")
  const pending = status === "pending"
  const error = (status === "failed" || status === "too-many-images" || status === "limit-exceeded")
    ? downloadErrors[status] : undefined

  useEffect(() => {
    if (status !== "requested") return
    const timer = window.setTimeout(() => setStatus("idle"), downloadNoticeDuration)
    return () => window.clearTimeout(timer)
  }, [status])

  useEffect(() => {
    const anchor = menuAnchor?.current
    if (!menuOpen || !anchor) return
    const viewport = window.visualViewport
    const listeners = new AbortController()
    const options = { signal: listeners.signal }
    let viewportCenter = getViewportCenter()
    const position = new IntersectionObserver(([entry]) => {
      position.unobserve(anchor)
      if (entry && !listeners.signal.aborted) {
        setMenuEdge(getMenuEdge(entry.boundingClientRect, getViewportCenter()))
      }
    })
    const observePosition = () => position.observe(anchor)
    const onViewportChange = () => {
      const center = getViewportCenter()
      if (center !== viewportCenter) observePosition()
      viewportCenter = center
    }
    const resize = new ResizeObserver(observePosition)
    resize.observe(anchor)
    window.addEventListener("resize", observePosition, options)
    viewport?.addEventListener("resize", onViewportChange, options)
    viewport?.addEventListener("scroll", onViewportChange, options)
    return () => {
      resize.disconnect()
      position.disconnect()
      listeners.abort()
    }
  }, [menuAnchor, menuOpen])

  async function download() {
    setStatus("pending")
    try {
      await beforeDownload()
      const archive = await prepare()
      downloadBlob(archive.blob, downloadName(archive.title, "zip"))
      setStatus("requested")
    } catch (error) {
      if (error instanceof OriginalCountExceeded) setStatus("too-many-images")
      else if (error instanceof ArchiveLimitExceeded) setStatus("limit-exceeded")
      else setStatus("failed")
    }
  }

  function retry() {
    trigger.current?.focus()
    void download()
  }

  return (
    <div className="project-download">
      {menuAnchor ? <MenuTrigger isOpen={menuOpen} onOpenChange={(open) => {
        if (open) {
          const anchor = menuAnchor.current
          setMenuEdge(anchor ? getMenuEdge(anchor.getBoundingClientRect(), getViewportCenter()) : "end")
          setStatus((current) => current === "requested" ? "idle" : current)
        }
        setMenuOpen(open)
      }}>
        <Button ref={trigger} className="project-download-menu-trigger" type="button" aria-label="파일 메뉴" isPending={pending}>
          {pending ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <Ellipsis aria-hidden="true" />}
        </Button>
        <Popover className="project-download-menu" triggerRef={menuAnchor} containerPadding={menuViewportPadding}
          style={{ position: "fixed" }}
          placement={menuEdge === "start" ? "bottom start" : "bottom end"}>
          <Menu aria-label="파일 메뉴">
            <MenuItem textValue={archiveLabel} onAction={() => void download()}>
              <Archive aria-hidden="true" />{archiveLabel}
            </MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger> : <TooltipTrigger>
        <Button ref={trigger} className="project-download-button" type="button"
          aria-label={archiveLabel} isPending={pending} onPress={() => void download()}>
          {pending ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <Archive aria-hidden="true" />}
        </Button>
        <Tooltip className="control-tooltip">{archiveLabel}</Tooltip>
      </TooltipTrigger>}
      <div className="project-download-status">
        <span role="status" className="project-download-pending">{pending && "편집용 ZIP 준비 중"}</span>
        {error && <div className="project-download-error">
          <p role="alert"><CircleAlert aria-hidden="true" />{error}</p>
          {status === "failed" && <Button type="button" className="project-download-retry"
            aria-label="편집용 ZIP 저장 다시 시도" onPress={retry}>다시 시도</Button>}
        </div>}
      </div>
      <p role="status" className="project-download-toast">
        {status === "requested" && <><Check aria-hidden="true" />편집용 ZIP 다운로드를 요청했습니다.</>}
      </p>
    </div>
  )
}
