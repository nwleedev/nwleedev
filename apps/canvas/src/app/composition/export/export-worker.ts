import type { ExportRequest } from "@/features/export-image"
import { render } from "@/features/export-image/composition"
import { respondToWorkerRequest } from "@/shared/worker"

respondToWorkerRequest(({ request, scale }: { request: ExportRequest; scale?: number }) => render(request, scale))
