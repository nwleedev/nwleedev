import { observeSize, type Subscription } from "@/shared/observe"

export type MemoCaretLine = {
  top: number
  bottom: number
  clientLeft: number
  clientRight: number
  readClientX: () => number
}

export function observeMemoCaret(
  input: HTMLTextAreaElement,
  scale: number,
  report: (line: MemoCaretLine | undefined) => void,
): Subscription {
  const document = input.ownerDocument
  const layout = document.createElement("div")
  layout.className = "editor-memo-caret"
  layout.setAttribute("aria-hidden", "true")
  const prefix = document.createTextNode("")
  const suffix = document.createElement("span")
  const tail = document.createTextNode("")
  suffix.append(tail)
  layout.append(prefix, suffix)
  input.after(layout)
  const cursor = document.createRange()
  const readClientX = () => {
    cursor.setStart(tail, 0)
    cursor.collapse(true)
    return cursor.getBoundingClientRect().left
  }

  let frame: number | undefined
  let scroll = 0
  let lineHeight = 0
  const listeners = new AbortController()

  const position = new IntersectionObserver(([entry]) => {
    if (listeners.signal.aborted) return
    if (!entry?.rootBounds || frame !== undefined || document.activeElement !== input || !(lineHeight > 0)) return
    const root = entry.rootBounds
    const textTop = entry.boundingClientRect.top - root.top
    const row = Math.round(textTop / lineHeight)
    const top = (row * lineHeight) - scroll
    const bottom = top + lineHeight
    if (bottom <= 0 || top >= root.height) {
      report(undefined)
      return
    }
    report({
      top: Math.max(0, top),
      bottom: Math.min(root.height, bottom),
      clientLeft: root.left,
      clientRight: root.right,
      readClientX,
    })
  }, { root: layout })

  function measure() {
    frame = undefined
    if (listeners.signal.aborted || document.activeElement !== input) return
    const style = getComputedStyle(input)
    lineHeight = Number.parseFloat(style.lineHeight) * scale
    scroll = input.scrollTop * scale
    const caret = input.selectionDirection === "backward" ? input.selectionStart : input.selectionEnd
    layout.style.fontSize = style.fontSize
    prefix.data = input.value.slice(0, caret)
    tail.data = input.value.slice(caret) || "\u200b"
    position.takeRecords()
    position.unobserve(suffix)
    position.observe(suffix)
  }

  function schedule() {
    if (listeners.signal.aborted) return
    frame ??= requestAnimationFrame(measure)
  }

  const resize = observeSize(input, (entry) => {
    layout.style.inlineSize = entry.contentRect.width + "px"
    schedule()
  })
  const options = { passive: true, signal: listeners.signal }
  input.addEventListener("input", schedule, options)
  input.addEventListener("scroll", schedule, options)
  input.addEventListener("selectionchange", schedule, options)
  input.addEventListener("select", schedule, options)
  document.addEventListener("selectionchange", schedule, options)

  return {
    unsubscribe() {
      if (listeners.signal.aborted) return
      listeners.abort()
      resize.unsubscribe()
      position.disconnect()
      position.takeRecords()
      if (frame !== undefined) cancelAnimationFrame(frame)
      layout.remove()
    },
  }
}
