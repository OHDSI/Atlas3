/**
 * characterization-result-mapper unit tests
 */
import { describe, it, expect, vi } from 'vitest'

import {
  computeBinaryStdDiff,
  mapCharacterizationResultReport,
  mapCharacterizationResults,
  DEFAULT_STRATA_KEY,
} from '@/utils/characterization-result-mapper'

vi.mock('@/utils/logger', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

describe('mapCharacterizationResults', () => {
  it('returns empty arrays for an empty input', () => {
    const out = mapCharacterizationResults([])
    expect(out.prevalence).toEqual([])
    expect(out.distribution).toEqual([])
  })

  it('drops rows missing required ids', () => {
    const out = mapCharacterizationResults([
      { foo: 'bar' },
      null,
      'string',
      { analysisId: 1 }, // no covariateId
      { covariateId: 2 }, // no analysisId
    ])
    expect(out.prevalence).toEqual([])
    expect(out.distribution).toEqual([])
  })

  it('maps a single-cohort prevalence row', () => {
    const raw = [
      {
        analysisId: 100,
        analysisName: 'Race',
        covariateId: 8527,
        covariateName: 'race = White',
        conceptId: 8527,
        conceptName: 'White',
        domainId: 'DEMOGRAPHICS',
        cohortId: 1,
        cohortName: 'Cohort A',
        count: 42,
        pct: 7.5,
      },
    ]
    const out = mapCharacterizationResults(raw)
    expect(out.distribution).toEqual([])
    expect(out.prevalence).toHaveLength(1)
    const row = out.prevalence[0]
    expect(row.analysisId).toBe(100)
    expect(row.covariateId).toBe(8527)
    expect(row.cohorts).toEqual([{ id: 1, name: 'Cohort A' }])
    expect(row.count[DEFAULT_STRATA_KEY]['1']).toBe(42)
    expect(row.pct[DEFAULT_STRATA_KEY]['1']).toBe(7.5)
    // Single cohort -> no std-diff
    expect(row.stdDiff).toBeUndefined()
  })

  it('groups two-cohort prevalence rows and computes stdDiff', () => {
    const raw = [
      {
        analysisId: 100,
        analysisName: 'Race',
        covariateId: 8527,
        covariateName: 'race = White',
        conceptId: 8527,
        cohortId: 1,
        cohortName: 'Target',
        count: 100,
        pct: 50,
      },
      {
        analysisId: 100,
        analysisName: 'Race',
        covariateId: 8527,
        covariateName: 'race = White',
        conceptId: 8527,
        cohortId: 2,
        cohortName: 'Comparator',
        count: 50,
        pct: 30,
      },
    ]
    const out = mapCharacterizationResults(raw)
    expect(out.prevalence).toHaveLength(1)
    const row = out.prevalence[0]
    expect(row.cohorts).toEqual([
      { id: 1, name: 'Target' },
      { id: 2, name: 'Comparator' },
    ])
    expect(row.pct[DEFAULT_STRATA_KEY]['1']).toBe(50)
    expect(row.pct[DEFAULT_STRATA_KEY]['2']).toBe(30)

    // Manual: p1=0.5, p2=0.3; denom = sqrt((0.25 + 0.21) / 2) = sqrt(0.23)
    const expected = (0.5 - 0.3) / Math.sqrt((0.5 * 0.5 + 0.3 * 0.7) / 2)
    expect(row.stdDiff).toBeCloseTo(expected, 6)
  })

  it('respects an explicit resultType discriminator over inferred type', () => {
    const raw = [
      {
        analysisId: 200,
        analysisName: 'Length of stay',
        covariateId: 1,
        covariateName: 'length of stay',
        conceptId: 0,
        cohortId: 1,
        cohortName: 'Cohort A',
        resultType: 'DISTRIBUTION',
        count: 1234, // would otherwise look like prevalence
        avg: 7.2,
        stdDev: 2.1,
        min: 0,
        p10: 1,
        p25: 3,
        median: 7,
        p75: 10,
        p90: 14,
        max: 30,
      },
    ]
    const out = mapCharacterizationResults(raw)
    expect(out.prevalence).toEqual([])
    expect(out.distribution).toHaveLength(1)
    const dist = out.distribution[0]
    expect(dist.avg[DEFAULT_STRATA_KEY]['1']).toBe(7.2)
    expect(dist.median[DEFAULT_STRATA_KEY]['1']).toBe(7)
    expect(dist.max[DEFAULT_STRATA_KEY]['1']).toBe(30)
    expect(dist.count?.[DEFAULT_STRATA_KEY]?.['1']).toBe(1234)
    expect(dist.cohorts).toEqual([{ id: 1, name: 'Cohort A' }])
  })

  it('keys multiple strata under their strataId', () => {
    const raw = [
      {
        analysisId: 1,
        covariateId: 100,
        covariateName: 'X',
        conceptId: 100,
        cohortId: 1,
        strataId: 'M',
        strataName: 'Male',
        count: 5,
        pct: 5,
      },
      {
        analysisId: 1,
        covariateId: 100,
        covariateName: 'X',
        conceptId: 100,
        cohortId: 1,
        strataId: 'F',
        strataName: 'Female',
        count: 7,
        pct: 7,
      },
    ]
    const out = mapCharacterizationResults(raw)
    expect(out.prevalence).toHaveLength(1)
    expect(out.prevalence[0].count.M['1']).toBe(5)
    expect(out.prevalence[0].count.F['1']).toBe(7)
  })

  it('expands comparative target and comparator items', () => {
    const out = mapCharacterizationResults([{
      analysisId: 1, analysisName: 'Measures', covariateId: 2, covariateName: 'Weight', conceptId: 3,
      resultType: 'DISTRIBUTION', targetCohortId: 10, targetCohortName: 'Target', targetAvg: 70,
      targetCount: 40, comparatorCount: 35, targetStdDev: 8, targetMin: 45, targetP10: 50, targetP25: 60, targetMedian: 70,
      targetP75: 80, targetP90: 90, targetMax: 100, comparatorCohortId: 20,
      comparatorCohortName: 'Comparator', comparatorAvg: 75, comparatorStdDev: 9,
      comparatorMin: 50, comparatorP10: 55, comparatorP25: 65, comparatorMedian: 75,
      comparatorP75: 85, comparatorP90: 95, comparatorMax: 105,
    }])

    expect(out.distribution).toHaveLength(1)
    const distribution = out.distribution[0]
    expect(distribution.cohorts).toEqual([{ id: 10, name: 'Target' }, { id: 20, name: 'Comparator' }])
    expect(distribution.avg.overall).toEqual({ '10': 70, '20': 75 })
    expect(distribution.max.overall).toEqual({ '10': 100, '20': 105 })
    expect(distribution.count?.overall).toEqual({ '10': 40, '20': 35 })
  })

  it('keeps the full name of criteria-set and custom covariates instead of the colon-split short name', () => {
    const out = mapCharacterizationResults([
      { analysisId: 1, covariateId: 1, cohortId: 3, faType: 'CRITERIA_SET', count: 1, pct: 1,
        covariateName: 'Diabetes: type 1', covariateShortName: ' type 1' },
      { analysisId: 1, covariateId: 2, cohortId: 3, faType: 'CUSTOM_FE', count: 1, pct: 1,
        covariateName: 'Lab: HbA1c', covariateShortName: ' HbA1c' },
      { analysisId: 2, covariateId: 3, cohortId: 3, faType: 'PRESET', count: 1, pct: 1,
        covariateName: 'condition_era group during day -365 through 0 days relative to index: Diabetes',
        covariateShortName: ' Diabetes' },
    ])

    expect(out.prevalence.map(row => row.covariateName)).toEqual(['Diabetes: type 1', 'Lab: HbA1c', 'Diabetes'])
  })

  it('infers distribution rows and skips unclassifiable or cohortless rows', () => {
    const out = mapCharacterizationResults([
      { analysisId: 1, covariateId: 2, cohortId: 3, covariateShortName: ' Short name ', avg: 5, stdDev: 1 },
      { analysisId: 1, covariateId: 3, cohortId: 3 },
      { analysisId: 1, covariateId: 4, count: 1, pct: Number.NaN },
    ])

    expect(out.distribution[0]?.covariateName).toBe('Short name')
    expect(out.prevalence).toEqual([])
  })

  it('uses report defaults and preserves report cohorts for sparse distribution rows', () => {
    const out = mapCharacterizationResultReport({
      analysisId: 1, analysisName: 'Measures', resultType: 'DISTRIBUTION',
      cohorts: [{ cohortId: 1, cohortName: 'Target' }, { cohortId: 2, cohortName: 'Comparator' }],
      domainIds: [], items: [{ covariateId: 2, covariateName: 'Weight', conceptId: 3, cohortId: 1, avg: 70, stdDev: 8 }],
    })

    expect(out.distribution[0]?.analysisName).toBe('Measures')
    expect(out.distribution[0]?.cohorts).toEqual([{ id: 1, name: 'Target' }, { id: 2, name: 'Comparator' }])
  })

  it('normalizes two-cohort prevalence reports with fallback labels and server differences', () => {
    const out = mapCharacterizationResultReport({
      analysisId: 1, analysisName: 'Demographics', resultType: 'PREVALENCE',
      cohorts: [{ cohortId: 1, cohortName: 'Target' }, { cohortId: 2, cohortName: 'Comparator' }],
      domainIds: [], items: [
        { covariateId: 9, conceptId: 0, cohortId: 1, count: 10, pct: 10, diff: 0.25 },
        { covariateId: 9, conceptId: 0, cohortId: 2, count: 20, pct: 20, diff: 0.25 },
      ],
    })

    expect(out.prevalence[0]?.covariateName).toBe('Covariate 9')
    expect(out.prevalence[0]?.stdDiff).toBeDefined()
    expect(out.prevalence[0]?.stdDiffByStrata?.overall).toBe(0.25)
  })

  it('zero-fills a covariate missing from another subgroup', () => {
    const out = mapCharacterizationResultReport({
      analysisId: 1,
      analysisName: 'Demographics',
      cohorts: [{ cohortId: 1, cohortName: 'Target' }],
      domainIds: ['DEMOGRAPHICS'],
      items: [
        {
          analysisId: 1,
          covariateId: 100,
          covariateName: 'Male',
          conceptId: 100,
          cohortId: 1,
          strataId: 0,
          strataName: 'Overall',
          count: 50,
          pct: 50,
        },
        {
          analysisId: 1,
          covariateId: 200,
          covariateName: 'Female subgroup covariate',
          conceptId: 200,
          cohortId: 1,
          strataId: 2,
          strataName: 'Female',
          count: 10,
          pct: 10,
        },
      ],
    })

    const male = out.prevalence.find(row => row.covariateId === 100)
    expect(male?.count['2']?.['1']).toBe(0)
    expect(male?.pct['2']?.['1']).toBe(0)
    expect(male?.strataNames['2']).toBe('Female')
  })

  it('keeps temporal and annual series per cohort, sorted, once across strata', () => {
    const base = {
      analysisId: 1,
      covariateId: 100,
      covariateName: 'Condition X',
      conceptId: 100,
      resultType: 'PREVALENCE',
    }
    const out = mapCharacterizationResults([
      {
        ...base,
        cohortId: 1,
        strataId: 0,
        count: 5,
        pct: 50,
        temporal: [
          { startDay: 10, endDay: 10, count: 2, avg: 0.2 },
          { startDay: -5, endDay: -5, count: 1, avg: 0.1 },
          { count: 9, avg: 0.9 },
        ],
        temporalAnnual: [
          { year: 2021, count: 3, avg: 0.3 },
          { year: 2019, count: 4, avg: 0.4 },
        ],
      },
      {
        ...base,
        cohortId: 1,
        strataId: 2,
        count: 1,
        pct: 10,
        temporal: [{ startDay: 99, endDay: 99, count: 9, avg: 0.9 }],
      },
      { ...base, cohortId: 2, strataId: 0, count: 0, pct: 0, temporal: [], temporalAnnual: null },
    ])

    const stat = out.prevalence[0]
    expect(stat?.temporalByCohort).toEqual({
      '1': {
        temporal: [
          { startDay: -5, endDay: -5, count: 1, avg: 0.1 },
          { startDay: 10, endDay: 10, count: 2, avg: 0.2 },
        ],
        temporalAnnual: [
          { year: 2019, count: 4, avg: 0.4 },
          { year: 2021, count: 3, avg: 0.3 },
        ],
      },
    })
  })

  it('leaves temporalByCohort unset when no item carries temporal data', () => {
    const out = mapCharacterizationResults([
      { analysisId: 1, covariateId: 1, cohortId: 1, count: 1, pct: 1, resultType: 'PREVALENCE' },
    ])
    expect(out.prevalence[0]?.temporalByCohort).toBeUndefined()
  })

  it('surfaces classifiable-less rows with valid ids as unmapped', () => {
    const raw = [
      {
        analysisId: 500,
        analysisName: 'Days home vs hospital death',
        covariateId: 9001,
        covariateName: 'home death',
        faType: 'CUSTOM_FE',
        cohortId: 1,
        // no count/pct/avg/median/… — a custom-SQL shape the classifier
        // cannot fit into prevalence or distribution.
        deathPlace: 'home',
        deaths: 128,
      },
    ]
    const out = mapCharacterizationResults(raw)
    expect(out.prevalence).toEqual([])
    expect(out.distribution).toEqual([])
    expect(out.unmapped).toHaveLength(1)
    expect(out.unmapped[0]).toMatchObject({
      analysisId: 500,
      faType: 'CUSTOM_FE',
      deathPlace: 'home',
      deaths: 128,
    })
  })

  it('surfaces a classifiable row with no cohortId as unmapped', () => {
    const out = mapCharacterizationResults([
      {
        analysisId: 1,
        covariateId: 100,
        covariateName: 'X',
        conceptId: 100,
        // classifiable as prevalence (has count/pct) but no cohortId to key by
        count: 5,
        pct: 5,
      },
    ])
    expect(out.prevalence).toEqual([])
    expect(out.distribution).toEqual([])
    expect(out.unmapped).toHaveLength(1)
    expect(out.unmapped[0]).toMatchObject({ analysisId: 1, covariateId: 100 })
  })

  it('does not surface malformed id-less rows as unmapped', () => {
    const out = mapCharacterizationResults([{ foo: 'bar' }, null, { analysisId: 1 }])
    expect(out.prevalence).toEqual([])
    expect(out.distribution).toEqual([])
    expect(out.unmapped).toEqual([])
  })

  it('includes an empty unmapped array by default', () => {
    expect(mapCharacterizationResults([]).unmapped).toEqual([])
  })
})

describe('computeBinaryStdDiff', () => {
  it('returns undefined when inputs are missing', () => {
    expect(computeBinaryStdDiff(undefined, 10)).toBeUndefined()
    expect(computeBinaryStdDiff(10, undefined)).toBeUndefined()
  })

  it('returns undefined when the denominator is zero', () => {
    expect(computeBinaryStdDiff(0, 0)).toBeUndefined()
    expect(computeBinaryStdDiff(100, 100)).toBeUndefined()
  })

  it.each([
    [0.8, 2],
    [2, 0.8],
    [0.4, 0.9],
    [1, 5],
  ])('reads prevalences of 1%% or less as percentages (%d vs %d)', (pct1, pct2) => {
    const a = pct1 / 100
    const b = pct2 / 100
    const expected = (a - b) / Math.sqrt((a * (1 - a) + b * (1 - b)) / 2)
    expect(computeBinaryStdDiff(pct1, pct2)).toBeCloseTo(expected, 12)
  })

  it('takes percentages (0-100)', () => {
    const v = computeBinaryStdDiff(50, 30)
    const expected = (0.5 - 0.3) / Math.sqrt((0.25 + 0.21) / 2)
    expect(v).toBeCloseTo(expected, 6)
  })
})
