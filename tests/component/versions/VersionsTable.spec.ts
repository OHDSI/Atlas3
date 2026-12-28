import { tr } from '../../helpers/i18n-mock'
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import VersionsTable from '@/components/versions/VersionsTable.vue'
import type { VersionsConfig, VersionsTableItem } from '@/components/versions/types'

vi.mock('@/composables/useI18n', async () => (await import('../../helpers/i18n-mock')).mockUseI18n)

const vuetify = createVuetify({ components, directives })

function row(overrides: Partial<VersionsTableItem>): VersionsTableItem {
  return {
    version: 1,
    assetId: 42,
    createdBy: { id: 1, name: 'Ada Lovelace' },
    createdDate: '2024-01-01T00:00:00Z',
    comment: null,
    archived: false,
    displayVersion: 1,
    isCurrent: false,
    isPreviewing: false,
    formattedDate: 'Jan 1, 2024',
    ...overrides,
  }
}

const config: VersionsConfig = {
  assetType: 'conceptset',
  assetId: 42,
  currentVersion: () => row({ version: 0, displayVersion: 'Current', isCurrent: true }),
  previewVersion: ref(null),
  canEdit: ref(true),
  isDirty: ref(false),
}

describe('VersionsTable (#509)', () => {
  it('marks only the previewed version as previewing', () => {
    const wrapper = mount(VersionsTable, {
      props: {
        config,
        filteredVersions: [
          row({ version: 0, displayVersion: 'Current', isCurrent: true }),
          row({ version: 2, displayVersion: 2, isPreviewing: true }),
          row({ version: 1, displayVersion: 1 }),
        ],
        loading: false,
        error: null,
        availableAuthors: [],
      },
      global: { plugins: [vuetify] },
    })

    expect(wrapper.find('[data-testid="version-previewing-2"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="version-previewing-2"]').text()).toBe('Previewing')
    expect(wrapper.find('[data-testid="version-previewing-1"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid^="version-previewing-"]')).toHaveLength(1)
  })
})

describe('VersionsTable interactions', () => {
  function mountTable(filteredVersions: VersionsTableItem[], canEdit = true) {
    return mount(VersionsTable, {
      props: {
        config: { ...config, canEdit: ref(canEdit) },
        filteredVersions,
        loading: false,
        error: null,
        availableAuthors: ['Ada Lovelace', 'Grace Hopper'],
      },
      global: { plugins: [vuetify] },
    })
  }

  it('passes the selected author to the parent and resets the selection on clear', async () => {
    const wrapper = mountTable([row({})])
    const select = wrapper.getComponent({ name: 'AtlasSelect' })
    expect(select.props('items')).toEqual([
      { title: 'Ada Lovelace', value: 'Ada Lovelace' },
      { title: 'Grace Hopper', value: 'Grace Hopper' },
    ])
    select.vm.$emit('update:modelValue', 'Grace Hopper')
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('author-filter')).toEqual([['Grace Hopper']])
    expect(select.props('modelValue')).toBe('Grace Hopper')
    await wrapper.get('.v-row button').trigger('click')
    expect(wrapper.emitted('clear-filters')).toEqual([[]])
    expect(select.props('modelValue')).toBeNull()
  })

  it('offers historical actions only on saved versions and sends the correct row', async () => {
    const saved = row({ version: 7, comment: 'Reviewed' })
    const wrapper = mountTable([row({ isCurrent: true, displayVersion: 'Current' }), saved])
    const [current, history] = wrapper.findAll('tbody tr')
    expect(current.findAll('button')).toHaveLength(0)
    const buttons = history.findAll('button')
    expect(buttons.map(button => button.text())).toEqual([
      tr('components.versions.preview'),
      tr('components.versions.editComment'),
      tr('components.versions.createACopy'),
    ])
    for (const button of buttons) await button.trigger('click')
    expect(wrapper.emitted('preview')).toEqual([[7]])
    expect(wrapper.emitted('edit-comment')).toEqual([[saved]])
    expect(wrapper.emitted('copy')).toEqual([[7]])
  })

  it('hides comment editing for read-only users', () => {
    const wrapper = mountTable([row({ comment: 'Reviewed' })], false)
    expect(wrapper.findAll('tbody button').map(button => button.text())).toEqual([
      tr('components.versions.preview'),
      tr('components.versions.createACopy'),
    ])
  })

  it('replaces the loading indicator with the error when loading fails', async () => {
    const wrapper = mountTable([])
    await wrapper.setProps({ loading: true })
    expect(wrapper.findComponent({ name: 'AtlasProgressLinear' }).exists()).toBe(true)
    await wrapper.setProps({ loading: false, error: 'History unavailable' })
    expect(wrapper.findComponent({ name: 'AtlasProgressLinear' }).exists()).toBe(false)
    expect(wrapper.getComponent({ name: 'AtlasAlert' }).text()).toContain('History unavailable')
  })

  it('fixes the header only above 100 rows', async () => {
    const items = Array.from({ length: 100 }, (_, i) => row({ version: i + 1 }))
    const wrapper = mountTable(items)
    const table = wrapper.getComponent({ name: 'AtlasDataTable' })
    expect(table.props('fixedHeader')).toBe(false)
    expect(table.props('height')).toBeUndefined()
    await wrapper.setProps({ filteredVersions: [...items, row({ version: 101 })] })
    expect(table.props('fixedHeader')).toBe(true)
    expect(table.props('height')).toBe('600px')
  })
})
