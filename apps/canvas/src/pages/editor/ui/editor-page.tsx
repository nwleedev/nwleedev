import { CircleAlert, RotateCcw } from "lucide-react"
import { Button } from "react-aria-components/Button"
import type { ReactNode } from "react"
import { Link } from "react-router"

type EditorPageProps = { children: ReactNode }

export function EditorPage({ children }: EditorPageProps) {
  return <main className="editor-page">{children}</main>
}

type EditorLoadErrorProps = {
  missing: boolean
  retrying: boolean
  onRetry: () => void
}

export function EditorLoadError({ missing, onRetry, retrying }: EditorLoadErrorProps) {
  return (
    <main className="editor-load-error">
      <div role="alert">
        <h1><CircleAlert aria-hidden="true" />
          {missing ? "프로젝트를 찾을 수 없습니다." : "프로젝트를 불러오지 못했습니다."}
        </h1>
      </div>
      <div>
        <Button type="button" isPending={retrying} onPress={onRetry}><RotateCcw aria-hidden="true" />다시 열기</Button>
        <Link to="/">목록으로 돌아가기</Link>
      </div>
    </main>
  )
}
