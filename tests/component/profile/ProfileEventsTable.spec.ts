import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import ProfileEventsTable from '@/components/profile/ProfileEventsTable.vue'
import { useProfileStore } from '@/stores/profile'

const vuetify = createVuetify({ components, directives })

describe('ProfileEventsTable', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('renders rows from filteredRecords', () => {
    const s = useProfileStore()
    s.person = {
      gender: 'M', yearOfBirth: 1980, monthOfBirth: null, dayOfBirth: null,
      ageAtIndex: 40, recordCount: 1,
      records: [
        { conceptId: 1, conceptName: 'Lisinopril', domain: 'Drug', startDate: 1, endDate: null, startDay: -45, endDay: null },
      ],
      cohorts: [], observationPeriods: [],
    } as never
    const w = mount(ProfileEventsTable, { global: { plugins: [vuetify] } })
    expect(w.text()).toContain('Lisinopril')
    expect(w.text()).toContain('-45')
  })

  it('search input updates store textFilter', async () => {
    const s = useProfileStore()
    s.person = {
      gender: 'M', yearOfBirth: 1980, monthOfBirth: null, dayOfBirth: null,
      ageAtIndex: 40, recordCount: 0, records: [], cohorts: [], observationPeriods: [],
    } as never
    const w = mount(ProfileEventsTable, { global: { plugins: [vuetify] } })
    await w.find('[data-test="profile-search"] input').setValue('foo')
    expect(s.textFilter).toBe('foo')
  })

  function withRecords() {
    const s = useProfileStore()
    s.person = {
      gender: 'M', yearOfBirth: 1980, monthOfBirth: null, dayOfBirth: null,
      ageAtIndex: 40, recordCount: 3,
      records: [
        { conceptId: 3, conceptName: 'Third', domain: 'Drug', startDate: null, endDate: null, startDay: 300, endDay: null },
        { conceptId: 1, conceptName: 'First', domain: 'Drug', startDate: null, endDate: null, startDay: -10, endDay: 5 },
        { conceptId: 2, conceptName: 'Second', domain: 'Condition', startDate: null, endDate: null, startDay: 20, endDay: null },
      ],
      cohorts: [], observationPeriods: [],
    } as never
    return s
  }

  it('lists events by start day when it opens', () => {
    withRecords()
    const w = mount(ProfileEventsTable, { global: { plugins: [vuetify] } })
    const names = w.findAll('tbody tr').map(r => r.findAll('td')[1]?.text())
    expect(names).toEqual(['First', 'Second', 'Third'])
  })

  it('offers copy and CSV export of the events in table order', () => {
    useProfileStore().setRouteParams({ sourceKey: 'EUNOMIA', personId: 42, cohortDefinitionId: null })
    withRecords()
    const w = mount(ProfileEventsTable, { global: { plugins: [vuetify] } })
    const exp = w.findComponent('[data-test="profile-events-export"]')
    expect(exp.exists()).toBe(true)
    const data = exp.props('data') as Array<{ conceptName: string }>
    expect(data.map(r => r.conceptName)).toEqual(['First', 'Second', 'Third'])
    expect(exp.props('filename')).toBe('person-EUNOMIA-42-events')
    expect((exp.props('headers') as Array<{ key: string }>).map(h => h.key)).toEqual([
      'conceptId', 'conceptName', 'domain', 'startDay', 'endDay',
    ])
  })

  it('exports only the events left by the search filter', () => {
    const s = withRecords()
    s.setTextFilter('Second')
    const w = mount(ProfileEventsTable, { global: { plugins: [vuetify] } })
    const data = w.findComponent('[data-test="profile-events-export"]').props('data') as Array<{ conceptName: string }>
    expect(data.map(r => r.conceptName)).toEqual(['Second'])
  })
})
