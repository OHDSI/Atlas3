import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import CharacterizationPerAnalysisView from '@/components/characterization/CharacterizationPerAnalysisView.vue'
import type { LinkedCohort } from '@/models/characterization.types'
import { tr } from '../../helpers/i18n-mock'

const vuetify = createVuetify({ components, directives })
const COHORTS: LinkedCohort[] = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }]

describe('CharacterizationPerAnalysisView', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('renders a PrevalenceTable per analysis group', () => {
    const w = mount(CharacterizationPerAnalysisView, {
      global: { plugins: [vuetify], stubs: ['PrevalenceTable', 'DistributionTable'] },
      props: {
        prevalence: [
          { analysisId: 1, analysisName: 'A', covariateId: 11, covariateName: 'X',
            conceptId: 0, cohorts: COHORTS,
            count: { overall: { '1': 1, '2': 1 } },
            pct: { overall: { '1': 50, '2': 50 } } },
          { analysisId: 2, analysisName: 'B', covariateId: 21, covariateName: 'Y',
            conceptId: 0, cohorts: COHORTS,
            count: { overall: { '1': 1, '2': 1 } },
            pct: { overall: { '1': 30, '2': 30 } } },
        ],
        distribution: [],
        cohorts: COHORTS,
        threshold: 0,
        selectedAnalysisIds: [],
        selectedDomains: [],
        selectedCohortIds: [],
      },
    })
    const tables = w.findAllComponents({ name: 'PrevalenceTable' })
    expect(tables).toHaveLength(2)
  })

  it('passes collapsed analysis state to its result table', async () => {
    const w = mount(CharacterizationPerAnalysisView, {
      global: { plugins: [vuetify], stubs: ['PrevalenceTable', 'DistributionTable'] },
      props: {
        prevalence: [
          { analysisId: 1, analysisName: 'A', covariateId: 11, covariateName: 'X',
            conceptId: 0, cohorts: COHORTS,
            count: { overall: { '1': 1, '2': 1 } },
            pct: { overall: { '1': 50, '2': 50 } } },
          { analysisId: 2, analysisName: 'B', covariateId: 21, covariateName: 'Y',
            conceptId: 0, cohorts: COHORTS,
            count: { overall: { '1': 1, '2': 1 } },
            pct: { overall: { '1': 30, '2': 30 } } },
        ],
        distribution: [], cohorts: COHORTS, threshold: 0,
        selectedAnalysisIds: [], selectedDomains: [], selectedCohortIds: [],
      },
    })

    const firstTable = w.findAllComponents({ name: 'PrevalenceTable' })[0]!
    expect(firstTable.props('expanded')).toBe(true)
    await firstTable.vm.$emit('update:expanded', false)
    expect(firstTable.props('expanded')).toBe(false)
  })

  it('links expansion for both tables of an analysis and forwards exploration', async () => {
    const prevalence = {
      analysisId: 1, analysisName: 'Measures', covariateId: 11, covariateName: 'Weight', conceptId: 0,
      cohorts: COHORTS, count: { overall: { '1': 1, '2': 1 } }, pct: { overall: { '1': 50, '2': 50 } },
    }
    const distribution = {
      analysisId: 1, analysisName: 'Measures', covariateId: 12, covariateName: 'Height', conceptId: 0,
      cohorts: COHORTS, strataNames: {}, avg: { overall: { '1': 170, '2': 175 } }, stdDev: {}, min: {},
      p10: {}, p25: {}, median: {}, p75: {}, p90: {}, max: {},
    }
    const w = mount(CharacterizationPerAnalysisView, {
      global: { plugins: [vuetify], stubs: ['PrevalenceTable', 'DistributionTable'] },
      props: {
        prevalence: [prevalence], distribution: [distribution], cohorts: COHORTS, threshold: 0,
        selectedAnalysisIds: [], selectedDomains: [], selectedCohortIds: [],
      },
    })

    const prevalenceTable = w.findComponent({ name: 'PrevalenceTable' })
    const distributionTable = w.findComponent({ name: 'DistributionTable' })
    expect(prevalenceTable.exists()).toBe(true)
    expect(distributionTable.exists()).toBe(true)
    expect(prevalenceTable.element.compareDocumentPosition(distributionTable.element)
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    prevalenceTable.vm.$emit('explore', prevalence)
    expect(w.emitted('explore')).toEqual([[prevalence]])
    distributionTable.vm.$emit('update:expanded', false)
    await w.vm.$nextTick()
    expect(prevalenceTable.props('expanded')).toBe(false)
    expect(distributionTable.props('expanded')).toBe(false)
  })

  it('filters groups by analysis, domain, cohort, and threshold', () => {
    const rows = [
      { analysisId: 1, analysisName: 'A', covariateId: 1, covariateName: 'Pass', conceptId: 0,
        domainId: 'CONDITION', cohorts: COHORTS, count: { overall: { '1': 1, '2': 1 } }, pct: { overall: { '1': 75, '2': 5 } } },
      { analysisId: 2, analysisName: 'B', covariateId: 2, covariateName: 'Drop', conceptId: 0,
        domainId: 'DRUG', cohorts: COHORTS, count: { overall: { '1': 1, '2': 1 } }, pct: { overall: { '1': 10, '2': 5 } } },
    ]
    const w = mount(CharacterizationPerAnalysisView, {
      global: { plugins: [vuetify], stubs: ['PrevalenceTable', 'DistributionTable'] },
      props: {
        prevalence: rows, distribution: [], cohorts: COHORTS, threshold: 50,
        selectedAnalysisIds: [1], selectedDomains: ['CONDITION'], selectedCohortIds: [2],
      },
    })

    const table = w.findComponent({ name: 'PrevalenceTable' })
    expect(table.props('rows')).toHaveLength(1)
    expect(table.props('cohorts')).toEqual([{ id: 2, name: 'B' }])
  })

  // #327: one analysis can emit a row per concept, so the rows need narrowing
  // by text, not just by analysis, domain and threshold.
  it('drops covariate rows that do not match the search', () => {
    const w = mount(CharacterizationPerAnalysisView, {
      global: { plugins: [vuetify], stubs: ['PrevalenceTable', 'DistributionTable'] },
      props: {
        prevalence: [
          { analysisId: 1, analysisName: 'Conditions', covariateId: 11,
            covariateName: 'Major depression', conceptId: 0, cohorts: COHORTS,
            count: { overall: { '1': 1, '2': 1 } },
            pct: { overall: { '1': 50, '2': 50 } } },
          { analysisId: 1, analysisName: 'Conditions', covariateId: 12,
            covariateName: 'Essential hypertension', conceptId: 0, cohorts: COHORTS,
            count: { overall: { '1': 1, '2': 1 } },
            pct: { overall: { '1': 30, '2': 30 } } },
        ],
        distribution: [],
        cohorts: COHORTS,
        threshold: 0,
        selectedAnalysisIds: [],
        selectedDomains: [],
        selectedCohortIds: [],
        search: 'depression',
      },
    })

    const rows = w.findComponent({ name: 'PrevalenceTable' }).props('rows') as { covariateName: string }[]
    expect(rows.map(r => r.covariateName)).toEqual(['Major depression'])
  })

  it('drops an analysis group entirely when nothing in it matches', () => {
    const w = mount(CharacterizationPerAnalysisView, {
      global: { plugins: [vuetify], stubs: ['PrevalenceTable', 'DistributionTable'] },
      props: {
        prevalence: [
          { analysisId: 1, analysisName: 'Conditions', covariateId: 11,
            covariateName: 'Essential hypertension', conceptId: 0, cohorts: COHORTS,
            count: { overall: { '1': 1, '2': 1 } },
            pct: { overall: { '1': 50, '2': 50 } } },
        ],
        distribution: [],
        cohorts: COHORTS,
        threshold: 0,
        selectedAnalysisIds: [],
        selectedDomains: [],
        selectedCohortIds: [],
        search: 'depression',
      },
    })

    expect(w.findAllComponents({ name: 'PrevalenceTable' })).toHaveLength(0)
    expect(w.text()).toContain(tr('cc.viewEdit.workbench.empty.noDataTitle'))
  })

  function mountWithUnmapped(
    unmapped: Record<string, unknown>[],
    overrides: Record<string, unknown> = {}
  ) {
    return mount(CharacterizationPerAnalysisView, {
      global: {
        plugins: [vuetify],
        stubs: ['PrevalenceTable', 'DistributionTable', 'RawResultTable'],
      },
      props: {
        prevalence: [],
        distribution: [],
        unmapped,
        cohorts: COHORTS,
        threshold: 0,
        selectedAnalysisIds: [],
        selectedDomains: [],
        selectedCohortIds: [],
        ...overrides,
      },
    })
  }

  it('renders a RawResultTable per unmapped analysis group', () => {
    const w = mountWithUnmapped([
      { analysisId: 10, analysisName: 'Death place', covariateId: 1, deaths: 5 },
      { analysisId: 10, analysisName: 'Death place', covariateId: 2, deaths: 7 },
      { analysisId: 20, analysisName: 'Weekday', covariateId: 3, admits: 9 },
    ])
    const tables = w.findAllComponents({ name: 'RawResultTable' })
    expect(tables).toHaveLength(2)
    // Rows collapse into their analysisId group.
    const first = tables.find((t) => t.props('analysisId') === 10)
    expect(first?.props('rows')).toHaveLength(2)
  })

  it('falls back to a synthetic analysis name/id for rows without analysisId', () => {
    const w = mountWithUnmapped([{ covariateId: 1, value: 3 }])
    const table = w.findComponent({ name: 'RawResultTable' })
    expect(table.props('analysisId')).toBe(-1)
    expect(table.props('analysisName')).toBe('Analysis -1')
  })

  it('applies the analysis and domain filters to unmapped rows', () => {
    const rows = [
      { analysisId: 10, covariateId: 1, domainId: 'DEATH', v: 1 },
      { analysisId: 20, covariateId: 2, domainId: 'VISIT', v: 2 },
    ]
    // Analysis filter keeps only analysis 10.
    const byAnalysis = mountWithUnmapped(rows, { selectedAnalysisIds: [10] })
    let tables = byAnalysis.findAllComponents({ name: 'RawResultTable' })
    expect(tables).toHaveLength(1)
    expect(tables[0].props('analysisId')).toBe(10)

    // Domain filter keeps only the VISIT row.
    const byDomain = mountWithUnmapped(rows, { selectedDomains: ['VISIT'] })
    tables = byDomain.findAllComponents({ name: 'RawResultTable' })
    expect(tables).toHaveLength(1)
    expect(tables[0].props('analysisId')).toBe(20)
  })

  it('shows the empty state when nothing (including unmapped) matches', () => {
    const w = mountWithUnmapped([])
    expect(w.findComponent({ name: 'RawResultTable' }).exists()).toBe(false)
    expect(w.find('.char-per-analysis__empty').exists()).toBe(true)
  })
})
