import { translateCapability, parseCohortExpressionArg } from './translate'
import { parsePatchOperations } from './cohort-expression'
import { applyProposalDirect } from '@/plugins/host/pythiaBridge'
import { logger } from '@/utils/logger'

export interface ApplyResult {
  applied: boolean
  kind?: string
  id?: number | string
  name?: string
  error?: string
}

export async function applyCapability(
  name: string,
  args: Record<string, unknown>
): Promise<ApplyResult> {
  const proposal = translateCapability(name, args)
  if (!proposal) {
    // Say why when we can, so the agent fixes the definition instead of
    // retrying the same one blind.
    if (name === 'set_cohort_expression') {
      const parsed = parseCohortExpressionArg(args)
      if ('problem' in parsed) return { applied: false, error: parsed.problem }
    }
    if (name === 'edit_cohort_expression') {
      const parsed = parsePatchOperations(args.operations)
      if ('problem' in parsed) return { applied: false, error: parsed.problem }
    }
    return { applied: false }
  }
  try {
    const res = await applyProposalDirect(proposal)
    if (res?.applied === false) {
      return { applied: false, kind: (proposal as { kind: string }).kind, ...(res.error ? { error: res.error } : {}) }
    }
    return { applied: true, kind: (proposal as { kind: string }).kind, id: res?.id, name: res?.name }
  } catch (err) {
    logger.error('capabilities', `applyCapability failed for "${name}"`, err)
    return { applied: false, kind: (proposal as { kind: string }).kind }
  }
}
