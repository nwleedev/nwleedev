import { Ellipsis } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react"
import { Dialog, DialogTrigger } from "react-aria-components/Dialog"
import { Popover } from "react-aria-components/Popover"

import { IconButton, Tooltip } from "@/shared/ui"

type CompactToolsProps = {
  compact: boolean
  children: ReactNode
  trigger: Ref<HTMLButtonElement>
}

export function CompactTools({ compact, children, trigger }: CompactToolsProps) {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = menu.current
    if (!open || !element) return
    let frame = 0
    function closeAfterAction(event: MouseEvent) {
      if (!(event.target instanceof Element) || !event.target.closest("button")) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setOpen(false))
    }
    element.addEventListener("click", closeAfterAction, true)
    return () => {
      cancelAnimationFrame(frame)
      element.removeEventListener("click", closeAfterAction, true)
    }
  }, [open])

  if (!compact) return children

  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Tooltip label="캔버스 도구 더보기" isDisabled={open}>
        <IconButton ref={trigger} className="editor-more-tools" aria-label="캔버스 도구 더보기">
          <Ellipsis aria-hidden="true" />
        </IconButton>
      </Tooltip>
      <Popover className="editor-tool-popover" placement="top end" isNonModal>
        <Dialog aria-label="캔버스 도구">
          <div className="editor-tool-menu" ref={menu}>{children}</div>
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}
