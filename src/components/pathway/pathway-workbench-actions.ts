import type { PathwayExecution } from '@/models/pathway.types'

export async function refreshPathwayExecutions(input: {
  pathwayId: number | null | undefined
  selectedExecutionId: number | null | undefined
  listExecutions: (pathwayId: number) => Promise<{ success: boolean; data?: PathwayExecution[]; error?: unknown }>
  onExecutions: (executions: PathwayExecution[]) => void
  onLoading: (loading: boolean) => void
  onSelectExecution: (id: number) => void
  logError: (message: string, error?: unknown) => void
  followNewest?: boolean
}): Promise<void> {
  if (!input.pathwayId) {
    input.onExecutions([])
    return
  }
  input.onLoading(true)
  try {
    const result = await input.listExecutions(input.pathwayId)
    if (result.success && Array.isArray(result.data)) {
      input.onExecutions(result.data)
      const newest = result.data.reduce<PathwayExecution | undefined>(
        (max, execution) => (!max || execution.id > max.id ? execution : max),
        undefined
      )
      if (!input.selectedExecutionId) {
        const latestCompleted = result.data.find(execution => execution.status === 'COMPLETED')
        if (latestCompleted) input.onSelectExecution(latestCompleted.id)
      } else if (
        input.followNewest &&
        newest?.status === 'COMPLETED' &&
        newest.id !== input.selectedExecutionId
      ) {
        input.onSelectExecution(newest.id)
      }
    } else {
      input.logError('PathwayWorkbench listPathwayExecutions failed', result.error)
    }
  } finally {
    input.onLoading(false)
  }
}

export async function runPathwayGeneration(input: {
  generation: { start: (sourceKey: string) => Promise<boolean>; error: { value: string | null } } | null
  sourceKey: string
  refreshExecutions: () => Promise<void>
  logError: (message: string, error?: unknown) => void
}): Promise<void> {
  if (!input.generation) return
  const ok = await input.generation.start(input.sourceKey)
  if (!ok) input.logError('PathwayWorkbench start failed', input.generation.error.value)
  await input.refreshExecutions()
}

export async function runPathwayGenerations(input: {
  pathwayId: number | null | undefined
  sourceKeys: string[]
  start: (pathwayId: number, sourceKey: string) => Promise<{ success: boolean; error?: unknown }>
  refreshExecutions: () => Promise<void>
  logError: (message: string, error?: unknown) => void
}): Promise<void> {
  const pathwayId = input.pathwayId
  if (!pathwayId) return
  await Promise.all(input.sourceKeys.map(async sourceKey => {
    try {
      const result = await input.start(pathwayId, sourceKey)
      if (!result.success) input.logError('PathwayWorkbench start failed for ' + sourceKey, result.error)
    } catch (error) {
      input.logError('PathwayWorkbench start failed for ' + sourceKey, error)
    }
  }))
  await input.refreshExecutions()
}

export async function cancelPathwayGeneration(input: {
  generation: { cancel: (sourceKey: string) => Promise<boolean>; error: { value: string | null } } | null
  sourceKey: string
  refreshExecutions: () => Promise<void>
  logError: (message: string, error?: unknown) => void
}): Promise<void> {
  if (!input.generation) return
  const ok = await input.generation.cancel(input.sourceKey)
  if (!ok) input.logError('PathwayWorkbench cancel failed', input.generation.error.value)
  await input.refreshExecutions()
}

export async function maybeFetchPathwaySources(input: {
  sourceCount: number
  isLoading: boolean
  fetchDataSources: () => Promise<void>
}): Promise<void> {
  if (input.sourceCount === 0 && !input.isLoading) {
    await input.fetchDataSources()
  }
}