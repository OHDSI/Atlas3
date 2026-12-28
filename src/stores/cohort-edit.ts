import type { AgentProposal } from '@/models/agent.types'
import type { CohortExpression } from '@/models/circe-types'
import {
  translateAgentEvent,
  translateAgentCriteriaGroups,
  registerConceptSets,
} from './agent-proposal-circe'

export type DraftProposal = Extract<
  AgentProposal,
  { kind: 'setObservationPeriod' | 'addInclusionRule' | 'addEntryEvent' }
>

// Mutate the editor's reactive document in place. Draft callers pass an isolated clone.
export function applyCohortEdit(expression: CohortExpression, proposal: DraftProposal) {
  switch (proposal.kind) {
    case 'setObservationPeriod': {
      if (!expression.PrimaryCriteria) {
        expression.PrimaryCriteria = {}
      }
      expression.PrimaryCriteria.ObservationWindow = {
        PriorDays: proposal.observationPeriod.priorDays,
        PostDays: proposal.observationPeriod.postDays,
      }
      break
    }
    case 'addInclusionRule': {
      if (!expression.InclusionRules) {
        expression.InclusionRules = []
      }
      if (!expression.ConceptSets) {
        expression.ConceptSets = []
      }

      // The rule's criteriaGroups used to be dropped, so an exclusion rule
      // built with a zero-occurrence cardinality saved with an empty
      // expression and excluded nobody, while applyProposal still reported
      // success.
      const translated = translateAgentCriteriaGroups(
        proposal.rule.criteriaGroups,
        expression.ConceptSets
      )
      if (translated.dropped > 0) {
        return { applied: false, reason: 'untranslatable-criteria' } as const
      }

      registerConceptSets(expression.ConceptSets, translated.conceptSets)
      expression.InclusionRules.push({
        name: proposal.rule.name,
        description: proposal.rule.description,
        expression: translated.group,
      })
      break
    }
    case 'addEntryEvent': {
      // criteriaType from the proposal is the Circe wrapper key (e.g. 'ConditionOccurrence').
      // Demographic goes in DemographicCriteriaList, not CriteriaList — not yet supported here.
      const criteriaType = proposal.event.criteriaType
      if (criteriaType === 'Demographic') {
        return { applied: false, reason: 'unsupported-kind' } as const
      }

      // Previously pushed `{ [criteriaType]: {} }`, dropping the concept set
      // the agent attached — so "add a diabetes entry event" reached
      // generation as every condition occurrence in the database.
      if (!expression.ConceptSets) {
        expression.ConceptSets = []
      }
      const translated = translateAgentEvent(proposal.event, expression.ConceptSets)
      if (!translated) {
        return { applied: false, reason: 'untranslatable-criteria' } as const
      }

      if (!expression.PrimaryCriteria) {
        expression.PrimaryCriteria = {}
      }
      if (!expression.PrimaryCriteria.CriteriaList) {
        expression.PrimaryCriteria.CriteriaList = []
      }
      if (!expression.ConceptSets) {
        expression.ConceptSets = []
      }

      registerConceptSets(expression.ConceptSets, translated.conceptSets)

      // `replace` is what distinguishes "set the entry event" from "add
      // another one". It was never read, so set_entry_event left the previous
      // entry event in place and the cohort qualified on either.
      if (proposal.replace) {
        expression.PrimaryCriteria.CriteriaList.length = 0
      }
      expression.PrimaryCriteria.CriteriaList.push(translated.criteria)
      break
    }
    default:
      return { applied: false, reason: 'unsupported-kind' } as const
  }
  return { applied: true } as const
}
