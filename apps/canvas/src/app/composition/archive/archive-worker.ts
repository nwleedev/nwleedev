import { respondToWorkerRequest } from "@/shared/worker"

import { writeProject } from "./write-project"

respondToWorkerRequest(writeProject)
