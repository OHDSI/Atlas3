/**
 * Pins handleCopy's per-assetType service dispatch. A chained ternary's
 * fall-through else previously let 'ir' silently reuse the concept-set
 * copy service (PUTting to /conceptset/{irId}/... with an IR id) - this
 * mounts the real component for every asset type and asserts each one
 * calls its own copy service and none of the others.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref, type PropType } from 'vue'
import VersionsTabContent from '@/components/versions/VersionsTabContent.vue'
import type { VersionsConfig, VersionsTableItem } from '@/components/versions/types'

const mockPush = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
}))

vi.mock('@/composables/useI18n', () => ({
  useI18n: () => ({
    t: (key: string, fallback?: string) => ref(fallback ?? key),
    tv: (key: string, fallback?: string) => fallback ?? key,
  }),
}))

const copyCohort = vi.fn()
const copyConceptSet = vi.fn()
const copyPathway = vi.fn()
const copyIR = vi.fn()
const copyCharacterization = vi.fn()
const copyReusable = vi.fn()
const getPathwayVersions = vi.fn()

vi.mock('@/services/cohort-definition-versions.service', () => ({
  getVersions: vi.fn().mockResolvedValue([]),
  updateVersion: vi.fn(),
  copyVersion: (...args: unknown[]) => copyCohort(...args),
}))
vi.mock('@/services/concept-set-versions.service', () => ({
  getVersions: vi.fn().mockResolvedValue([]),
  updateVersion: vi.fn(),
  copyVersion: (...args: unknown[]) => copyConceptSet(...args),
}))
vi.mock('@/services/pathway-versions.service', () => ({
  getPathwayVersions: (...args: unknown[]) => getPathwayVersions(...args),
  updatePathwayVersion: vi.fn(),
  copyPathwayVersion: (...args: unknown[]) => copyPathway(...args),
}))
vi.mock('@/services/incidence-rate-versions.service', () => ({
  getIncidenceRateVersions: vi.fn().mockResolvedValue([]),
  updateIncidenceRateVersion: vi.fn(),
  copyIncidenceRateVersion: (...args: unknown[]) => copyIR(...args),
}))

vi.mock('@/services/characterization-versions.service', () => ({
  getVersions: vi.fn().mockResolvedValue([]),
  updateVersion: vi.fn(),
  copyVersion: (...args: unknown[]) => copyCharacterization(...args),
}))

vi.mock('@/services/reusable-versions.service', () => ({
  getReusableVersions: vi.fn().mockResolvedValue([]),
  updateReusableVersion: vi.fn(),
  copyReusableVersion: (...args: unknown[]) => copyReusable(...args),
}))

const VersionsTableStub = defineComponent({
  name: 'VersionsTable',
  props: {
    filteredVersions: {
      type: Array as PropType<VersionsTableItem[]>,
      default: () => [],
    },
  },
  emits: ['preview', 'edit-comment', 'copy', 'clear-filters', 'author-filter'],
  template: '<div />',
})

const VersionCommentDialogStub = defineComponent({
  name: 'VersionCommentDialog',
  props: {
    modelValue: Boolean,
    version: {
      type: Object,
      default: null,
    },
  },
  emits: ['saved', 'update:modelValue'],
  template: '<div data-testid="comment-dialog" />',
})

function makeConfig(assetType: VersionsConfig['assetType']): VersionsConfig {
  const current: VersionsTableItem = {
    version: 0,
    assetId: 42,
    createdBy: { id: 0, name: '' },
    createdDate: '',
    comment: null,
    archived: false,
    displayVersion: 'Current',
    isCurrent: true,
    isPreviewing: false,
    formattedDate: '',
  }
  return {
    assetType,
    assetId: 42,
    currentVersion: () => current,
    previewVersion: ref(null),
    canEdit: ref(true),
    isDirty: ref(false),
  }
}

const copyServices = {
  cohortdefinition: copyCohort,
  conceptset: copyConceptSet,
  'pathway-analysis': copyPathway,
  ir: copyIR,
  characterization: copyCharacterization,
  reusable: copyReusable,
} as const

async function flushAsync() {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('VersionsTabContent handleCopy dispatch', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    copyCohort.mockResolvedValue({ id: 101 })
    copyConceptSet.mockResolvedValue({ id: 102 })
    copyPathway.mockResolvedValue({ id: 103 })
    copyIR.mockResolvedValue({ id: 104 })
    copyCharacterization.mockResolvedValue({ id: 105 })
    copyReusable.mockResolvedValue({ id: 106 })
    getPathwayVersions.mockResolvedValue([])
  })

  for (const assetType of Object.keys(copyServices) as (keyof typeof copyServices)[]) {
    it(`dispatches a ${assetType} copy to its own service only`, async () => {
      const wrapper = mount(VersionsTabContent, {
        props: { config: makeConfig(assetType) },
        global: {
          stubs: {
            VersionsTable: VersionsTableStub,
            VersionCommentDialog: true,
            AtlasSnackbar: true,
          },
        },
      })
      await flushAsync()

      wrapper.findComponent(VersionsTableStub).vm.$emit('copy', 3)
      await flushAsync()

      expect(copyServices[assetType]).toHaveBeenCalledWith(42, 3)
      for (const [otherType, fn] of Object.entries(copyServices)) {
        if (otherType === assetType) {
          expect(fn).toHaveBeenCalledWith(42, 3)
        } else {
          expect(fn).not.toHaveBeenCalled()
        }
      }

      wrapper.unmount()
    })
  }

  it('navigates to a preview and opens the selected version comment dialog', async () => {
    const wrapper = mount(VersionsTabContent, {
      props: { config: makeConfig('pathway-analysis') },
      global: {
        stubs: {
          VersionsTable: VersionsTableStub,
          VersionCommentDialog: VersionCommentDialogStub,
          AtlasSnackbar: true,
        },
      },
    })
    await flushAsync()
    const table = wrapper.findComponent(VersionsTableStub)

    table.vm.$emit('preview', 4)
    table.vm.$emit('edit-comment', { version: 4, comment: null })
    await flushAsync()

    expect(mockPush).toHaveBeenCalledWith({ path: '/pathway-analysis/42/version/4' })
    const dialog = wrapper.getComponent(VersionCommentDialogStub)
    expect(dialog.props('modelValue')).toBe(true)
    expect(dialog.props('version')).toMatchObject({ version: 4 })
    dialog.vm.$emit('update:modelValue', false)
    await flushAsync()
    expect(dialog.props('modelValue')).toBe(false)
  })

  it.each([
    ['Updated comment', 'Updated comment'],
    [undefined, null],
  ])('updates the list when the saved comment is %s and dismisses feedback', async (comment, expected) => {
    getPathwayVersions.mockResolvedValueOnce([{
      version: 4,
      assetId: 42,
      createdBy: { id: 1, name: 'Author' },
      createdDate: '2025-01-01T00:00:00.000Z',
      comment: 'Original comment',
      archived: false,
    }])
    const wrapper = mount(VersionsTabContent, {
      props: { config: makeConfig('pathway-analysis') },
      global: { stubs: { VersionsTable: VersionsTableStub, VersionCommentDialog: VersionCommentDialogStub, AtlasSnackbar: true } },
    })
    await flushAsync()
    wrapper.findComponent(VersionCommentDialogStub).vm.$emit('saved', { version: 4, comment })
    await flushAsync()

    expect(wrapper.findComponent(VersionsTableStub).props('filteredVersions')).toContainEqual(expect.objectContaining({ version: 4, comment: expected }))
    const snackbar = wrapper.getComponent({ name: 'AtlasSnackbar' })
    expect(snackbar.props('severity')).toBe('success')
    expect(snackbar.props('modelValue')).toBe(true)
    snackbar.vm.$emit('update:modelValue', false)
    await flushAsync()
    expect(snackbar.props('modelValue')).toBe(false)
  })

  it('does not navigate when the user rejects an unsaved-change warning', async () => {
    const config = makeConfig('ir')
    config.isDirty.value = true
    vi.stubGlobal('confirm', vi.fn(() => false))
    const wrapper = mount(VersionsTabContent, {
      props: { config },
      global: { stubs: { VersionsTable: VersionsTableStub, VersionCommentDialog: true, AtlasSnackbar: true } },
    })
    await flushAsync()
    wrapper.findComponent(VersionsTableStub).vm.$emit('preview', 5)
    await flushAsync()

    expect(mockPush).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('leaves the preview intact when the user cancels a copy with unsaved changes', async () => {
    const config = makeConfig('ir')
    config.isDirty.value = true
    config.previewVersion.value = { version: 5, assetId: 42, createdDate: 0, archived: false }
    config.clearPreview = vi.fn()
    vi.stubGlobal('confirm', vi.fn(() => false))
    try {
      const wrapper = mount(VersionsTabContent, {
        props: { config },
        global: { stubs: { VersionsTable: VersionsTableStub, VersionCommentDialog: true, AtlasSnackbar: true } },
      })
      await flushAsync()
      wrapper.getComponent(VersionsTableStub).vm.$emit('copy', 5)
      await flushAsync()
      expect(confirm).toHaveBeenCalledOnce()
      expect(copyIR).not.toHaveBeenCalled()
      expect(config.clearPreview).not.toHaveBeenCalled()
      expect(config.previewVersion.value?.version).toBe(5)
      expect(mockPush).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('shows an error snackbar when copying a version fails', async () => {
    copyIR.mockRejectedValueOnce(new Error('copy failed'))
    const wrapper = mount(VersionsTabContent, {
      props: { config: makeConfig('ir') },
      global: { stubs: { VersionsTable: VersionsTableStub, VersionCommentDialog: true, AtlasSnackbar: true } },
    })
    await flushAsync()
    wrapper.findComponent(VersionsTableStub).vm.$emit('copy', 3)
    await flushAsync()

    expect(wrapper.findComponent({ name: 'AtlasSnackbar' }).props('severity')).toBe('danger')
  })

  it('clears preview state and navigates after a successful copy', async () => {
    vi.useFakeTimers()
    const config = makeConfig('cohortdefinition')
    config.previewVersion.value = { version: 3 }
    config.clearPreview = vi.fn()
    const wrapper = mount(VersionsTabContent, {
      props: { config },
      global: { stubs: { VersionsTable: VersionsTableStub, VersionCommentDialog: true, AtlasSnackbar: true } },
    })
    await flushAsync()
    wrapper.findComponent(VersionsTableStub).vm.$emit('copy', 3)
    await flushAsync()
    await vi.runAllTimersAsync()

    expect(config.clearPreview).toHaveBeenCalled()
    expect(mockPush).toHaveBeenCalledWith({ path: '/cohorts/101' })
    vi.useRealTimers()
  })

  it('continues a confirmed dirty copy and clears preview state without a callback', async () => {
    const config = makeConfig('ir')
    config.isDirty.value = true
    config.previewVersion.value = { version: 3 }
    vi.stubGlobal('confirm', vi.fn(() => true))
    const wrapper = mount(VersionsTabContent, {
      props: { config },
      global: { stubs: { VersionsTable: VersionsTableStub, VersionCommentDialog: true, AtlasSnackbar: true } },
    })
    await flushAsync()
    wrapper.findComponent(VersionsTableStub).vm.$emit('copy', 3)
    await flushAsync()

    expect(copyIR).toHaveBeenCalledWith(42, 3)
    expect(config.previewVersion.value).toBeNull()
    vi.unstubAllGlobals()
  })

  it('keeps the current row visible while filtering history and restores all rows on clear', async () => {
    const snapshot = { assetId: 42, createdDate: 1704067200000, archived: false }
    getPathwayVersions.mockResolvedValueOnce([
      { ...snapshot, version: 1, createdBy: { id: 1, name: 'Ada' } },
      { ...snapshot, version: 2, createdBy: { id: 2, name: 'Grace' } },
    ])
    const wrapper = mount(VersionsTabContent, {
      props: { config: makeConfig('pathway-analysis') },
      global: {
        stubs: { VersionsTable: VersionsTableStub, VersionCommentDialog: true, AtlasSnackbar: true },
      },
    })
    await flushAsync()
    const table = wrapper.getComponent(VersionsTableStub)
    const displayed = () => table.props('filteredVersions').map(row => row.version)
    expect(displayed()).toEqual([0, 2, 1])

    table.vm.$emit('author-filter', 'Ada')
    await flushAsync()
    expect(displayed()).toEqual([0, 1])

    table.vm.$emit('clear-filters')
    await flushAsync()
    expect(displayed()).toEqual([0, 2, 1])
    expect(getPathwayVersions).toHaveBeenCalledOnce()
  })
})
