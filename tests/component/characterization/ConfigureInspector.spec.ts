import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import ConfigureInspector from '@/components/characterization/ConfigureInspector.vue'
import { DEFAULT_TABLE1_CONFIG } from '@/models/characterization.types'

const vuetify = createVuetify({ components, directives })
const baseProps = () => ({
  open: true,
  config: { ...DEFAULT_TABLE1_CONFIG },
  cohortCount: 2,
  hasStrata: true,
})

describe('ConfigureInspector', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each([
    ['group-by-analysis', 'groupByAnalysis'],
    ['show-counts', 'showCounts'],
    ['show-percent', 'showPercent'],
    ['stddiff', 'showStdDiff'],
    ['stddiff-ci', 'showStdDiffCI'],
    ['strata-as-cols', 'strataAsCols'],
  ] as const)('changes only the %s setting', async (id, field) => {
    const props = baseProps()
    const w = mount(ConfigureInspector, { global: { plugins: [vuetify] }, props })
    const enabled = !props.config[field]
    await w.get(`[data-testid="configure-${id}"] input`).setValue(enabled)
    expect(w.emitted('update:config')).toEqual([[{ ...props.config, [field]: enabled }]])
    expect(props.config[field]).toBe(!enabled)
  })

  it('keeps the chosen top K when enabling pinning and enforces a minimum of one', async () => {
    const props = baseProps()
    const w = mount(ConfigureInspector, { global: { plugins: [vuetify] }, props })
    await w.get('[data-testid="configure-pin-topk"] input').setValue(true)
    const config = { ...props.config, pinTopK: { enabled: true, k: 10 } }
    expect(w.emitted('update:config')).toEqual([[config]])
    await w.setProps({ config })
    const input = w.get('input[type="number"]')
    await input.setValue('25')
    expect(w.emitted('update:config')?.at(-1)).toEqual([{ ...config, pinTopK: { enabled: true, k: 25 } }])
    await input.setValue('')
    expect(w.emitted('update:config')?.at(-1)).toEqual([{ ...config, pinTopK: { enabled: true, k: 1 } }])
  })

  it('changes continuous formatting independently of binary formatting', () => {
    const props = baseProps()
    const w = mount(ConfigureInspector, { global: { plugins: [vuetify] }, props })
    const format = w.findAllComponents({ name: 'AtlasSelect' })
      .find(select => select.attributes('data-testid') === 'configure-continuous-format')!
    format.vm.$emit('update:modelValue', 'median-iqr')
    expect(w.emitted('update:config')).toEqual([[{ ...props.config, continuousFormat: 'median-iqr' }]])
  })

  it('does not render when closed', () => {
    const w = mount(ConfigureInspector, {
      global: { plugins: [vuetify] },
      props: { ...baseProps(), open: false },
    })
    expect(w.find('[data-testid="configure-inspector"]').exists()).toBe(false)
  })

  it('emits update:config when binary format changes', async () => {
    const w = mount(ConfigureInspector, {
      global: { plugins: [vuetify] },
      props: baseProps(),
    })
    const sel = w.findComponent({ name: 'VSelect' })
    await sel.vm.$emit('update:modelValue', 'pct')
    const evt = w.emitted('update:config')
    expect(evt).toBeTruthy()
    expect((evt![0]![0] as { binaryFormat: string }).binaryFormat).toBe('pct')
  })

  it('disables Std Diff toggle when cohortCount !== 2', () => {
    const w = mount(ConfigureInspector, {
      global: { plugins: [vuetify] },
      props: { ...baseProps(), cohortCount: 1 },
    })
    const tgl = w.find('[data-testid="configure-stddiff"] input')
    expect((tgl.element as HTMLInputElement).disabled).toBe(true)
  })

  it('disables Strata-as-cols when hasStrata is false', () => {
    const w = mount(ConfigureInspector, {
      global: { plugins: [vuetify] },
      props: { ...baseProps(), hasStrata: false },
    })
    const tgl = w.find('[data-testid="configure-strata-as-cols"] input')
    expect((tgl.element as HTMLInputElement).disabled).toBe(true)
  })

  it('emits close when × is clicked', async () => {
    const w = mount(ConfigureInspector, {
      global: { plugins: [vuetify] },
      props: baseProps(),
    })
    await w.find('[data-testid="configure-close"]').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
  })
})
