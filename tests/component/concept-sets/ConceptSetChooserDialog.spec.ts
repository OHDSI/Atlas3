import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DOMWrapper, mount, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { createPinia, setActivePinia } from 'pinia'
import type { ConceptSetListItem } from '@/models/concept-set.types'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../helpers/i18n-mock')
  return mockUseI18n
})

vi.mock('@/services/concept-set.service', () => ({
  getAllConceptSets: vi.fn().mockResolvedValue([]),
  getConceptSetById: vi.fn().mockResolvedValue(null),
  createConceptSet: vi.fn().mockResolvedValue(null),
  updateConceptSet: vi.fn().mockResolvedValue(null),
  deleteConceptSet: vi.fn().mockResolvedValue(false),
}))

import ConceptSetChooserDialog from '@/components/concepts/ConceptSetChooserDialog.vue'
import { getAllConceptSets } from '@/services/concept-set.service'
import { useConceptSetsStore } from '@/stores/concept-sets'

const vuetify = createVuetify({ components, directives })

global.ResizeObserver = vi.fn().mockImplementation(function () {
  return {
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }
})

const sampleSets: ConceptSetListItem[] = [
  { id: 1, name: 'Diabetes Conditions', createdBy: 'alice' },
  { id: 5, name: 'Hypertension Drugs', createdBy: { id: 2, name: null, login: 'bob' } },
  { id: 9, name: 'Asthma Concepts', createdBy: 'carol' },
]

function makeWrapper(opts: { modelValue?: boolean; excludeId?: number | string; sets?: ConceptSetListItem[] } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useConceptSetsStore()
  store.conceptSets = opts.sets ?? sampleSets

  const wrapper = mount(ConceptSetChooserDialog, {
    global: { plugins: [vuetify, pinia] },
    attachTo: document.body,
    props: {
      modelValue: opts.modelValue ?? true,
      ...(opts.excludeId !== undefined ? { excludeId: opts.excludeId } : {}),
    },
  })
  return { wrapper, store }
}

describe('ConceptSetChooserDialog', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('fetches an empty repository on open and reuses the loaded rows on reopen', async () => {
    vi.mocked(getAllConceptSets).mockResolvedValueOnce(sampleSets)
    const { wrapper, store } = makeWrapper({ modelValue: false, sets: [] })
    const fetch = vi.spyOn(store, 'fetchAll')
    expect(store.loading).toBe(false)
    await wrapper.setProps({ modelValue: true })
    await flushPromises()
    expect(fetch).toHaveBeenCalledTimes(1)
    const body = new DOMWrapper(document.body)
    await body.get('[data-testid="chooser-search"] input').setValue('missing')
    expect(body.find('[data-testid="chooser-empty"]').exists()).toBe(true)
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    await flushPromises()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(body.findAll('[data-testid^="chooser-row-"]')).toHaveLength(3)
  })

  it('waits for a pending repository load without a duplicate request or empty message', async () => {
    const { wrapper, store } = makeWrapper({ modelValue: false, sets: [] })
    store.loading = true
    const fetch = vi.spyOn(store, 'fetchAll')
    await wrapper.setProps({ modelValue: true })
    await flushPromises()
    expect(fetch).not.toHaveBeenCalled()
    expect(wrapper.findComponent({ name: 'AtlasProgressLinear' }).exists()).toBe(true)
    expect(document.querySelector('[data-testid="chooser-empty"]')).toBeNull()
    store.loading = false
    await flushPromises()
    expect(document.querySelector('[data-testid="chooser-empty"]')).not.toBeNull()
  })

  it('falls back to the author name or a blank cell when login is unavailable', async () => {
    makeWrapper({ sets: [
      { id: 1, name: 'A', createdBy: { id: 1, login: '', name: 'Jane Doe' } },
      { id: 2, name: 'B', createdBy: { id: 2, login: '', name: null } },
      { id: 3, name: 'C' },
    ] })
    await flushPromises()
    const body = new DOMWrapper(document.body)
    const author = (id: number) => body.get(`[data-testid="chooser-row-${id}"] td:nth-child(3)`).text()
    expect(author(1)).toBe('Jane Doe')
    expect(author(2)).toBe('')
    expect(author(3)).toBe('')
  })

  it('restores all rows when the search field is cleared to null', async () => {
    const { wrapper } = makeWrapper()
    await flushPromises()
    const field = wrapper.getComponent({ name: 'AtlasTextField' })
    const body = new DOMWrapper(document.body)
    await body.get('[data-testid="chooser-search"] input').setValue('Asthma')
    expect(body.findAll('[data-testid^="chooser-row-"]')).toHaveLength(1)
    field.vm.$emit('update:modelValue', null)
    await flushPromises()
    expect(body.findAll('[data-testid^="chooser-row-"]')).toHaveLength(3)
  })

  it('leaves the chooser open when a row lacks a numeric repository id', async () => {
    // @ts-expect-error Exercise the selection guard against a malformed repository id.
    const { wrapper } = makeWrapper({ sets: [{ id: 'local', name: 'Local set' }] })
    await flushPromises()
    await new DOMWrapper(document.body).get('[data-testid="chooser-select-local"]').trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('closes without selecting a row when Cancel is clicked', async () => {
    const { wrapper } = makeWrapper()
    await flushPromises()
    await new DOMWrapper(document.body).get('[data-testid="chooser-cancel"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('passes through dialog visibility changes', async () => {
    const { wrapper } = makeWrapper()
    await flushPromises()
    wrapper.getComponent({ name: 'AtlasDialog' }).vm.$emit('update:modelValue', false)
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('renders all rows when the store is seeded with three concept sets', async () => {
    makeWrapper()
    await flushPromises()

    expect(document.body.querySelector('[data-testid="chooser-row-1"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="chooser-row-5"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="chooser-row-9"]')).not.toBeNull()
  })

  it('hides the row whose id matches excludeId', async () => {
    makeWrapper({ excludeId: 5 })
    await flushPromises()

    expect(document.body.querySelector('[data-testid="chooser-row-1"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="chooser-row-5"]')).toBeNull()
    expect(document.body.querySelector('[data-testid="chooser-row-9"]')).not.toBeNull()
  })

  it('filters rows by case-insensitive name substring as the user types', async () => {
    makeWrapper()
    await flushPromises()

    const search = document.body.querySelector('[data-testid="chooser-search"] input') as HTMLInputElement
    expect(search).not.toBeNull()
    search.value = 'diab'
    search.dispatchEvent(new Event('input'))
    await flushPromises()

    expect(document.body.querySelector('[data-testid="chooser-row-1"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="chooser-row-5"]')).toBeNull()
    expect(document.body.querySelector('[data-testid="chooser-row-9"]')).toBeNull()
  })

  it('filters rows by concept set id', async () => {
    makeWrapper()
    await flushPromises()

    const search = document.body.querySelector('[data-testid="chooser-search"] input') as HTMLInputElement
    search.value = '5'
    search.dispatchEvent(new Event('input'))
    await flushPromises()

    expect(document.body.querySelector('[data-testid="chooser-row-5"]')).not.toBeNull()
    expect(document.body.querySelector('[data-testid="chooser-row-1"]')).toBeNull()
    expect(document.body.querySelector('[data-testid="chooser-row-9"]')).toBeNull()
  })

  it('sorts by the author name shown in the row', async () => {
    makeWrapper({
      sets: [
        { id: 1, name: 'A', createdBy: { id: 1, name: 'Zoe Admin', login: 'zoe' } },
        { id: 5, name: 'B', createdBy: 'bob' },
        { id: 9, name: 'C', createdBy: { id: 3, name: null, login: 'carl' } },
      ],
    })
    await flushPromises()
    const authorHeader = [...document.body.querySelectorAll('th')].find(th => th.textContent?.includes('Author'))!
    const rowIds = () =>
      [...document.body.querySelectorAll('[data-testid^="chooser-row-"]')].map(row => row.getAttribute('data-testid'))

    authorHeader.click()
    await flushPromises()
    expect(rowIds()).toEqual(['chooser-row-5', 'chooser-row-9', 'chooser-row-1'])

    authorHeader.click()
    await flushPromises()
    expect(rowIds()).toEqual(['chooser-row-1', 'chooser-row-9', 'chooser-row-5'])
  })

  it('emits select with the row id and closes when the row Select button is clicked', async () => {
    const { wrapper } = makeWrapper()
    await flushPromises()

    const selectBtn = document.body.querySelector('[data-testid="chooser-select-9"]') as HTMLButtonElement
    expect(selectBtn).not.toBeNull()
    selectBtn.click()
    await flushPromises()

    const selected = wrapper.emitted('select')
    expect(selected).toBeTruthy()
    expect(selected![0]).toEqual([9])

    const closed = wrapper.emitted('update:modelValue')
    expect(closed).toBeTruthy()
    expect(closed![closed!.length - 1]).toEqual([false])
  })

  it('renders the empty-state element when the filter matches nothing', async () => {
    makeWrapper()
    await flushPromises()

    const search = document.body.querySelector('[data-testid="chooser-search"] input') as HTMLInputElement
    search.value = 'zzznothingmatches'
    search.dispatchEvent(new Event('input'))
    await flushPromises()

    expect(document.body.querySelector('[data-testid="chooser-empty"]')).not.toBeNull()
  })
})

