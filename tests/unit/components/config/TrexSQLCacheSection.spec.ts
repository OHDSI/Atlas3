import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import TrexSQLCacheSection from '@/components/config/TrexSQLCacheSection.vue'
import { listDataSources } from '@/services/datasource.service'
import { getCacheStatus, listCacheFiles, type CacheFile } from '@/services/trexsql.service'

vi.mock('@/composables/useI18n', async () => {
  const { mockUseI18n } = await import('../../../helpers/i18n-mock')
  return mockUseI18n
})
vi.mock('@/composables/useAuth', () => ({
  useAuth: () => ({ user: ref(null), isAuthenticated: ref(true) }),
}))
vi.mock('@/composables/useTrexSQLCache', () => ({
  useTrexSQLCache: () => ({ isTrexSQLEnabled: ref(true), initialize: vi.fn() }),
}))
vi.mock('@/composables/useEntityAccess', () => ({
  useSourceAccessFor: () => ({ canRead: () => true, canWrite: () => true }),
}))
vi.mock('@/services/datasource.service', () => ({ listDataSources: vi.fn() }))
vi.mock('@/services/trexsql.service', () => ({
  getCacheStatus: vi.fn(),
  buildCache: vi.fn(),
  listCacheFiles: vi.fn(),
  deleteCacheFile: vi.fn(),
}))

const vuetify = createVuetify({ components, directives })

const file = (databaseCode: string) =>
  ({
    fileName: `${databaseCode}.db`,
    databaseCode,
    sizeBytes: 1024,
    lastModified: 0,
    attached: true,
    orphaned: false,
    protected: false,
  }) as CacheFile

async function rowsFor(sourceKey: string, files: string[]) {
  vi.mocked(listDataSources).mockResolvedValue([
    { sourceId: 1, sourceKey, sourceName: 'Demo', daimons: [] },
  ] as never)
  vi.mocked(getCacheStatus).mockResolvedValue({ sourceKey, status: 'ready' } as never)
  vi.mocked(listCacheFiles).mockResolvedValue(files.map(file))
  const wrapper = mount(TrexSQLCacheSection, { global: { plugins: [vuetify] } })
  await flushPromises()
  return (
    wrapper.vm as unknown as {
      rows: { databaseCode: string; sourceKey: string | null; hasSource: boolean }[]
    }
  ).rows
}

describe('TrexSQLCacheSection', () => {
  beforeEach(() => setActivePinia(createPinia()))

  // File names as trexsql derives them from the source key.
  it.each([
    ['DEMO_CDM', 'DEMO_CDM'],
    ['demo-cdm', 'demo_cdm'],
    ['8d1f-22aa', '_8d1f_22aa'],
  ])('shows the cache of source %s with its file %s', async (sourceKey, code) => {
    expect(await rowsFor(sourceKey, [code])).toEqual([
      expect.objectContaining({ sourceKey, databaseCode: code, hasSource: true }),
    ])
  })

  it('lists a file without a source separately', async () => {
    expect(await rowsFor('demo-cdm', ['old_cdm'])).toEqual([
      expect.objectContaining({ sourceKey: 'demo-cdm', hasSource: true }),
      expect.objectContaining({ databaseCode: 'old_cdm', sourceKey: null, hasSource: false }),
    ])
  })
})
