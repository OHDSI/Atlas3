import { describe, expect, it } from 'vitest'
import { editDraft, emptyDraft } from '../src/plugins/host/capabilities/draft'

const event = { domain: 'Condition', conceptId: 201826, conceptName: 'Diabetes' }
describe('headless CIRCE editing', () => {
  it('composes entry, observation and inclusion without changing earlier revisions', () => {
    const blank = emptyDraft()
    const entry = editDraft(blank, 'set_entry_event', event)
    const window = editDraft(entry, 'set_observation_window', { priorDays: 365, postDays: 0 })
    const result = editDraft(window, 'add_inclusion_rule', {
      name: 'Prior diagnosis',
      logicType: 'ALL',
      events: [event],
    })
    expect(blank.PrimaryCriteria?.CriteriaList).toEqual([])
    expect(entry.PrimaryCriteria?.ObservationWindow?.PriorDays).toBe(0)
    expect(window.InclusionRules).toEqual([])
    expect(result.PrimaryCriteria?.ObservationWindow?.PriorDays).toBe(365)
    expect(result.InclusionRules).toHaveLength(1)
    expect(result.PrimaryCriteria?.CriteriaList).toEqual([
      { ConditionOccurrence: { CodesetId: result.ConceptSets?.[0]?.id } },
    ])
    expect(editDraft(result, 'set_entry_event', event).PrimaryCriteria?.CriteriaList).toHaveLength(
      1
    )
  })
  it('rejects invalid windows and persistence operations', () => {
    const before = emptyDraft()
    expect(() => editDraft(before, 'save_cohort', {})).toThrow()
    expect(() =>
      editDraft(before, 'set_observation_window', { priorDays: -1, postDays: 0 })
    ).toThrow()
    expect(before).toEqual(emptyDraft())
  })
})
