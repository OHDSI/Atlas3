import {
  defaultExpression,
  CohortExpressionSchema,
  type CohortExpression,
} from '@/models/circe-types'
import { applyCohortEdit } from '@/stores/cohort-edit'
import { translateCapability } from './translate'

export const draftVersion = 1
export function emptyDraft() {
  return structuredClone(defaultExpression)
}

export function editDraft(current: CohortExpression, name: string, args: Record<string, unknown>) {
  if (!['set_entry_event', 'set_observation_window', 'add_inclusion_rule'].includes(name))
    throw Error('unsupported action')
  if (
    name === 'set_observation_window' &&
    ![args.priorDays, args.postDays].every(n => Number.isSafeInteger(n) && Number(n) >= 0)
  )
    throw Error('invalid window')
  if (
    name === 'add_inclusion_rule' &&
    (!Array.isArray(args.events) || !args.events.length || args.events.some(e => !e?.domain))
  )
    throw Error('invalid criteria')
  const proposal = translateCapability(name, args)
  if (!proposal) throw Error('invalid proposal')
  const expression = structuredClone(current)
  if (
    proposal.kind !== 'addEntryEvent' &&
    proposal.kind !== 'addInclusionRule' &&
    proposal.kind !== 'setObservationPeriod'
  )
    throw Error('unsupported proposal')
  const result = applyCohortEdit(expression, proposal)
  if (!result.applied) throw Error(result.reason)
  CohortExpressionSchema.parse(expression)
  return expression
}
