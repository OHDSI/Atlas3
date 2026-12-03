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
