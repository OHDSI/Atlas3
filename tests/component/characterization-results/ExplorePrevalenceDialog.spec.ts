/**
 * ExplorePrevalenceDialog component tests
 *
 * Covers the covariate detail panel that only renders when the dialog is open
 * and a covariate (`stat`) is selected, plus the empty state when it is not.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { useDataSourcesStore } from '@/stores/datasources'
import { useConceptDetailDrawerStore } from '@/stores/concept-detail-drawer'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { createPinia, setActivePinia } from 'pinia'

import ExplorePrevalenceDialog from '@/components/characterization-results/ExplorePrevalenceDialog.vue'
import { DEFAULT_STRATA_KEY } from '@/utils/characterization-result-mapper'
import type { PrevalenceStat } from '@/models/characterization.types'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../helpers/i18n-mock')
  return mockUseI18n
})

const vuetify = createVuetify({ components, directives })

global.ResizeObserver = vi.fn().mockImplementation(function () {
  return {
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }
})

function makeStat(overrides: Partial<PrevalenceStat> = {}): PrevalenceStat {
  return {
    analysisId: 100,
    analysisName: 'Demographics Race',
    covariateId: 8527,
    covariateName: 'race = White',
    conceptId: 8527,
    conceptName: 'White',
    domainId: 'Race',
    cohorts: [
      { id: 1, name: 'Target Cohort' },
      { id: 2, name: 'Comparator Cohort' },
    ],
    count: { [DEFAULT_STRATA_KEY]: { '1': 4200, '2': 1500 } },
    pct: { [DEFAULT_STRATA_KEY]: { '1': 42.5, '2': 30.25 } },
    stdDiff: 0.4187,
    ...overrides,
  }
}

function mountDialog(props: Partial<{ modelValue: boolean; stat: PrevalenceStat | null }> = {}) {
  setActivePinia(createPinia())
  return mount(ExplorePrevalenceDialog, {
    attachTo: document.body,
    global: { plugins: [vuetify, createPinia()] },
    props: {
      modelValue: true,
      stat: null,
      ...props,
    },
  })
}

describe('ExplorePrevalenceDialog', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('renders the covariate detail panel when open with a selected stat', () => {
    const stat = makeStat()
    mountDialog({ modelValue: true, stat })

    const text = document.body.textContent ?? ''

    // dt labels (lines 21, 25, 29, 41) — resolved via the i18n mock / en.json
    expect(text).toContain('Analysis')
    expect(text).toContain('Domain')
    expect(text).toContain('Concept Id')
    expect(text).toContain('Concept')

    // dd values driven by the stat
    expect(text).toContain('Demographics Race')
    expect(text).toContain('Race')
    expect(text).toContain('8527')
    expect(text).toContain('White')

    // per-cohort comparison table headers (lines 51, 54, 57)
    expect(text).toContain('Cohort')
    expect(text).toContain('Count')
    expect(text).toContain('Pct')

    // per-cohort rows render with formatted count/pct
    expect(text).toContain('Target Cohort')
    expect(text).toContain('Comparator Cohort')
    expect(text).toContain('4,200')
    expect(text).toContain('42.50%')

    // standardised mean difference label + value (line 90)
    expect(text).toContain('0.4187')
  })

  it('renders the empty state when open with no selected stat', () => {
    mountDialog({ modelValue: true, stat: null })

    const empty = document.body.querySelector('.explore__empty')
    expect(empty).toBeTruthy()
    expect((empty?.textContent ?? '').trim().length).toBeGreaterThan(0)

    // detail table absent when nothing is selected
    expect(document.body.querySelector('.explore__table')).toBeFalsy()
  })

  it('fetches the first source on demand and reuses it for subsequent concept clicks', async () => {
    const wrapper = mountDialog({ stat: makeStat() })
    const sources = useDataSourcesStore()
    const fetch = vi.spyOn(sources, 'fetchDataSources').mockImplementation(async () => {
      sources.sources = [{
        sourceId: 1, sourceName: 'Registry', sourceKey: 'REG', sourceDialect: 'postgresql', daimons: [],
      }]
    })
    const open = vi.spyOn(useConceptDetailDrawerStore(), 'open').mockImplementation(() => {})
    const link = document.querySelector<HTMLAnchorElement>('.explore__link')!
    link.click()
    await flushPromises()
    expect(open).toHaveBeenCalledWith('REG', 8527)
    link.click()
    await flushPromises()
    expect(open).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('leaves the drawer closed when no source can be loaded', async () => {
    const wrapper = mountDialog({ stat: makeStat() })
    const fetch = vi.spyOn(useDataSourcesStore(), 'fetchDataSources').mockRejectedValue(new Error('Offline'))
    const open = vi.spyOn(useConceptDetailDrawerStore(), 'open')
    document.querySelector<HTMLAnchorElement>('.explore__link')!.click()
    await flushPromises()
    expect(fetch).toHaveBeenCalledOnce()
    expect(open).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('distinguishes missing results from zero in a non-default stratum', async () => {
    const wrapper = mountDialog({ stat: makeStat({
      conceptId: 0, conceptName: '', domainId: '', stdDiff: undefined,
      count: { subgroup: { '1': 0 } }, pct: { subgroup: { '1': 0 } },
    }) })
    const values = () => Array.from(document.querySelectorAll('.explore__td-num'), cell => cell.textContent)
    expect(values()).toEqual(['0', '0.00%', '—', '—'])
    expect(document.querySelector('.explore__link')).toBeNull()
    expect(document.querySelector('.explore__stddiff')).toBeNull()
    expect(Array.from(document.querySelectorAll<HTMLElement>('.explore__bar'), el => el.style.width))
      .toEqual(['0%', '0%'])
    await wrapper.setProps({ stat: makeStat({ count: {}, pct: {} }) })
    expect(values()).toEqual(['—', '—', '—', '—'])
    wrapper.unmount()
  })

  it('forwards both dialog visibility changes and the footer close action', async () => {
    const wrapper = mountDialog({ stat: makeStat() })
    wrapper.getComponent({ name: 'AtlasDialog' }).vm.$emit('update:modelValue', false)
    const close = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Close')
    close!.click()
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toEqual([[false], [false]])
    wrapper.unmount()
  })

  describe('temporal distribution', () => {
    const q = (id: string) => document.body.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
    const temporalByCohort = {
      '1': {
        temporal: [{ startDay: -30, endDay: -1, count: 12, avg: 0.125 }],
        temporalAnnual: [
          { year: 2019, count: 40, avg: 0.4 },
          { year: 2020, count: 20, avg: 0.2 },
        ],
      },
      '2': {
        temporal: [{ startDay: 0, endDay: 0, count: 3, avg: 0.03 }],
        temporalAnnual: [],
      },
    }

    it('is hidden when the covariate has no temporal data', () => {
      mountDialog({ stat: makeStat() })
      expect(q('char-results-explore-temporal')).toBeNull()
    })

    it('shows the annual series for the first cohort with avg as a percentage', () => {
      mountDialog({ stat: makeStat({ temporalByCohort }) })

      expect(q('char-results-explore-temporal')).not.toBeNull()
      expect(q('char-results-explore-temporal-cohort-1')).not.toBeNull()
      expect(q('char-results-explore-temporal-cohort-2')).not.toBeNull()
      const table = q('char-results-explore-temporal-annual-table')
      const text = table?.textContent ?? ''
      expect(text).toContain('2019')
      expect(text).toContain('40.00%')
      expect(text).toContain('2020')
      expect(text).toContain('20.00%')
    })

    it('switches to an unlisted cohort and resets when a new covariate arrives', async () => {
      const wrapper = mountDialog({ stat: makeStat({ temporalByCohort: {
        '1': temporalByCohort['1'],
        '9': { temporalAnnual: [], temporal: [{ startDay: 0, endDay: 1, count: 0, avg: 0 }] },
      } }) })
      const tab = q('char-results-explore-temporal-cohort-9')!
      expect(tab.textContent?.trim()).toBe('9')
      tab.click()
      await flushPromises()
      const daily = q('char-results-explore-temporal-daily-table')!
      expect(daily.textContent).toContain('0.00%')
      expect(daily.querySelector<HTMLElement>('.explore__bar')!.style.width).toBe('0%')
      await wrapper.setProps({ stat: makeStat({ temporalByCohort: {
        '1': { temporal: [], temporalAnnual: temporalByCohort['1'].temporalAnnual },
      } }) })
      await flushPromises()
      expect(q('char-results-explore-temporal')?.textContent).toContain('2019')
      expect(q('char-results-explore-temporal-annual-table')).not.toBeNull()
      expect(q('char-results-explore-temporal-daily-table')).toBeNull()
      wrapper.unmount()
    })

    it('switches to the daily series', async () => {
      mountDialog({ stat: makeStat({ temporalByCohort }) })

      q('char-results-explore-temporal-view-daily')?.click()
      await new Promise(resolve => setTimeout(resolve, 0))

      const text = q('char-results-explore-temporal-daily-table')?.textContent ?? ''
      expect(text).toContain('-30')
      expect(text).toContain('-1')
      expect(text).toContain('12')
      expect(text).toContain('12.50%')
    })

    it('offers only the views a cohort has and hides the cohort tabs for a single cohort', () => {
      mountDialog({
        stat: makeStat({ temporalByCohort: { '2': temporalByCohort['2'] } }),
      })

      expect(q('char-results-explore-temporal-cohorts')).toBeNull()
      expect(q('char-results-explore-temporal-view-annual')).toBeNull()
      const text = q('char-results-explore-temporal-daily-table')?.textContent ?? ''
      expect(text).toContain('3.00%')
    })
  })
})
