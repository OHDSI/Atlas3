import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import SourceCodeStandardMappings from '@/components/concepts/SourceCodeStandardMappings.vue'
import {
  indexStandardConceptsBySource,
  type SourceCodeImportTarget,
} from '@/components/concepts/concept-set-import'
import type { Concept } from '@/models/concept-set.types'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})

const concept = (conceptId: number, conceptCode: string, vocabularyId: string): Concept => ({
  conceptId,
  conceptName: `Concept ${conceptId}`,
  conceptCode,
  domainId: 'Condition',
  vocabularyId,
  conceptClassId: 'Clinical Finding',
  standardConcept: vocabularyId === 'SNOMED' ? 'S' : null,
  invalidReason: null,
})

const e119 = concept(45542738, 'E11.9', 'ICD10CM')
const unmapped = concept(45600000, 'Z99.9', 'ICD10CM')
const t2dm: Concept = {
  ...concept(201826, '44054006', 'SNOMED'),
  conceptName: 'Type 2 diabetes mellitus',
}

function mountMappings(overrides: { loading?: boolean; failed?: boolean } = {}) {
  const target: SourceCodeImportTarget = 'source'
  return mount(SourceCodeStandardMappings, {
    props: {
      sources: [e119, unmapped],
      standardsBySource: indexStandardConceptsBySource([
        { concept: t2dm, mappedFromIds: [e119.conceptId] },
      ]),
      target,
      ...overrides,
    },
    global: { plugins: [createVuetify({ components, directives })] },
  })
}

describe('SourceCodeStandardMappings', () => {
  it('shows the standard concept id, name and vocabulary next to its source code', () => {
    const wrapper = mountMappings()

    const rows = wrapper.findAll('[data-testid="source-code-mapping-row"]')
    expect(rows).toHaveLength(1)
    const text = rows[0].text()
    expect(text).toContain('E11.9')
    expect(text).toContain('201826')
    expect(text).toContain('Type 2 diabetes mellitus')
    expect(text).toContain('SNOMED')
  })

  it('marks a source code without a standard mapping', () => {
    const wrapper = mountMappings()

    const rows = wrapper.findAll('[data-testid="source-code-unmapped-row"]')
    expect(rows).toHaveLength(1)
    expect(rows[0].text()).toContain('Z99.9')
    expect(rows[0].find('.v-chip').exists()).toBe(true)
  })

  it('emits the chosen import target', async () => {
    const wrapper = mountMappings()

    await wrapper.find('input[value="standard"]').setValue(true)

    expect(wrapper.emitted('update:target')).toEqual([['standard']])
  })

  it('shows a warning instead of the table and target choice when the lookup failed', () => {
    const wrapper = mountMappings({ failed: true })

    expect(wrapper.find('[data-testid="source-code-mappings-failed"]').exists()).toBe(true)
    expect(wrapper.find('input[type="radio"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="source-code-mapping-row"]').exists()).toBe(false)
  })

  it('shows a progress bar while the mappings load', () => {
    const wrapper = mountMappings({ loading: true })

    expect(wrapper.find('[data-testid="source-code-mappings-loading"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="source-code-mapping-row"]').exists()).toBe(false)
  })
})
