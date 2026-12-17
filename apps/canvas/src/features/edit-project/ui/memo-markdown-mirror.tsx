import { Fragment, memo, useMemo, type CSSProperties } from "react"

import { tokenizeMarkdown, type MarkdownLine, type MarkdownToken } from "../model/memo-markdown"

type MemoMarkdownMirrorStyle = CSSProperties & {
  "--memo-syntax-marker": string
  "--memo-code-surface": string
}

export type MemoMarkdownMirrorProps = {
  value: string
  fontSize: number
  syntaxMarkerColor: string
  codeSurfaceColor: string
}

export const MemoMarkdownMirror = memo(function MemoMarkdownMirror({
  value,
  fontSize,
  syntaxMarkerColor,
  codeSurfaceColor,
}: MemoMarkdownMirrorProps) {
  const lines: readonly MarkdownLine[] = useMemo(() => tokenizeMarkdown(value), [value])
  const mirrorStyle: MemoMarkdownMirrorStyle = {
    fontSize,
    "--memo-syntax-marker": syntaxMarkerColor,
    "--memo-code-surface": codeSurfaceColor,
  }
  const lastLineIndex = lines.length - 1

  return (
    <div className="memo-markdown-mirror" aria-hidden="true" style={mirrorStyle}>
      {lines.map((line, lineIndex) => (
        <Fragment key={lineIndex}>
          <span className="memo-md-line" data-kind={line.kind}>
            {line.tokens.map((token: MarkdownToken, tokenIndex: number) => (
              <span key={tokenIndex} className="memo-md-token" data-kind={token.kind}>
                {token.text}
              </span>
            ))}
          </span>
          {lineIndex < lastLineIndex ? "\n" : null}
        </Fragment>
      ))}
      {value.endsWith("\n") ? "\u200b" : null}
    </div>
  )
})
