import { CircleAlert, LoaderCircle } from "lucide-react"
import { Button } from "react-aria-components/Button"

import "./preview-feedback.css"

type PreviewFeedbackProps = {
  loading: boolean
  onRetry?: () => void
  subject?: string
}

export function PreviewFeedback({ loading, onRetry, subject = "미리보기" }: PreviewFeedbackProps) {
  if (onRetry) {
    return <div className="preview-feedback">
      <p role="alert"><CircleAlert aria-hidden="true" />{subject}를 생성하지 못했습니다.</p>
      <Button className="preview-retry" type="button" onPress={onRetry}>다시 시도</Button>
    </div>
  }

  if (loading) {
    return <div className="preview-feedback" role="status" aria-label={`${subject}를 생성하는 중입니다.`}>
      <LoaderCircle className="status-progress" aria-hidden="true" />
    </div>
  }
  return null
}
