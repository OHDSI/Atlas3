/**
 * resolveEmptyVariant — a run that completes but whose results cannot be
 * fetched. Before #291 this returned null, so the workbench fell through to
 * the result views and rendered them empty off the unpopulated arrays: the
 * server error never reached the screen and the run still looked healthy.
 */
import { describe, it, expect } from 'vitest'
import {
  resolveActiveRunSummary,
  resolveAvailableCohortsForFilter,
  resolveAvailableDomains,
  resolveCohorts,
  resolveEmptyVariant,
  resolveHasStrata,
  resolveHistorySourceName,
  resolveRunDisabledReason,
  resolveSelectedExecutionId,
} from '@/components/characterization/characterization-workbench-state'

const base = {
  characterizationId: 15,
  executionCount: 1,
  selectedExecutionId: 42,
}

describe('resolveEmptyVariant results-error (#291)', () => {
  it('reports a completed run whose results failed to load', () => {
    expect(
      resolveEmptyVariant({
        ...base,
        executionStatus: 'COMPLETED',
        resultsError: 'An exception occurred: java.lang.IllegalArgumentException',
      })
    ).toBe('results-error')
  })

  it('stays out of the way when a completed run loaded cleanly', () => {
    expect(
      resolveEmptyVariant({ ...base, executionStatus: 'COMPLETED', resultsError: null })
    ).toBeNull()
    expect(resolveEmptyVariant({ ...base, executionStatus: 'COMPLETED' })).toBeNull()
  })

  it('still calls a failed run failed, not a results error', () => {
    expect(
      resolveEmptyVariant({ ...base, executionStatus: 'FAILED', resultsError: 'boom' })
    ).toBe('run-failed')
  })

  it('still reports a run in progress ahead of any results error', () => {
    expect(
      resolveEmptyVariant({ ...base, executionStatus: 'RUNNING', resultsError: 'boom' })
    ).toBe('run-pending')
  })
})

describe('characterization filter options', () => {
  it('merges domains and cohorts across result types, retaining the first label for each id', () => {
    const a = { id: 1, name: 'A' }
    const b = { id: 2, name: 'B' }
    const stat = {
      analysisId: 1, analysisName: 'Age', covariateId: 2, covariateName: 'Age',
      conceptId: 0, strataNames: {}, count: {}, pct: {}, cohorts: [a],
    }
    const distribution = {
      ...stat, avg: {}, stdDev: {}, min: {}, p10: {}, p25: {}, median: {}, p75: {}, p90: {}, max: {},
      cohorts: [{ ...a, name: 'Renamed' }, b],
    }
    const results = {
      prevalence: [stat, { ...stat, domainId: 'Drug' }],
      distribution: [distribution, { ...distribution, domainId: 'Condition' }, { ...distribution, domainId: 'Drug' }],
    }
    expect(resolveAvailableDomains(results)).toEqual(['Condition', 'Drug'])
    expect(resolveAvailableCohortsForFilter(results)).toEqual([a, b])
    expect(resolveCohorts({ ...results, fallbackCohorts: [] })).toEqual([a, b])
    expect(resolveCohorts({ prevalence: [], distribution: [], fallbackCohorts: [b] })).toEqual([b])
  })

  it('uses the history source key if its source has been removed', () => {
    expect(resolveHistorySourceName({ historySourceKey: 'old', sources: [] })).toBe('old')
    expect(resolveEmptyVariant({ ...base, selectedExecutionId: null, executionStatus: 'COMPLETED' })).toBeNull()
  })
})

describe('characterization run state', () => {
  it('recognizes strata from a saved definition or a run label', () => {
    expect(resolveHasStrata({ stratasLength: 1, stratifiedBy: null })).toBe(true)
    expect(resolveHasStrata({ stratasLength: 0, stratifiedBy: 'Age' })).toBe(true)
    expect(resolveHasStrata({ stratasLength: 0, stratifiedBy: ' ' })).toBe(false)
    expect(resolveHasStrata({ stratasLength: 0, stratifiedBy: undefined })).toBe(false)
  })

  it('rejects malformed or repeated run parameters', () => {
    expect(resolveSelectedExecutionId('52')).toBe(52)
    expect(resolveSelectedExecutionId('bad')).toBeNull()
    expect(resolveSelectedExecutionId(['52', '53'])).toBeNull()
  })

  it('shows counts only when a run and its result count are available', () => {
    const execution = { id: 52, sourceKey: 'A' }
    expect(resolveActiveRunSummary({ execution: null, resultCount: 5 })).toBeNull()
    expect(resolveActiveRunSummary({ execution, resultCount: 0 })).toEqual(execution)
    expect(resolveActiveRunSummary({ execution, resultCount: 5 })).toEqual({ ...execution, resultCount: 5 })
    expect(resolveHistorySourceName({ historySourceKey: null, sources: [] })).toBe('')
    expect(resolveHistorySourceName({ historySourceKey: 'A', sources: [{ sourceKey: 'A', sourceName: 'Alpha' }] })).toBe('Alpha')
  })

  it('prioritizes an unsaved definition over pending changes when explaining a disabled run', () => {
    const translate = (key: string) => key
    expect(resolveRunDisabledReason({ characterizationId: null, isDirty: true, translate }))
      .toBe('characterizations.editor.executions.runDisabledNoId')
    expect(resolveRunDisabledReason({ characterizationId: 15, isDirty: true, translate }))
      .toBe('components.generation.unsavedChanges')
    expect(resolveRunDisabledReason({ characterizationId: 15, isDirty: false, translate })).toBe('')
    expect(resolveEmptyVariant({ ...base, characterizationId: null, executionStatus: null })).toBeNull()
    expect(resolveEmptyVariant({ ...base, executionCount: 0, executionStatus: null })).toBe('no-runs')
  })
})
