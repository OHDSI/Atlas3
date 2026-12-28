import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { prevalenceRamp } from '@/ui/chart-config'
import { createPinia } from 'pinia'
import InclusionRuleTreemap from '@/components/reports/inclusion/InclusionRuleTreemap.vue'

const vuetify = createVuetify({ components, directives })
// vue-echarts isn't auto-registered in tests; stub <v-chart> with a component
// that *declares* the `option` prop so Vue evaluates the bound `chartOption`
// computed (and its nested `decorate()` helper) for coverage.
const global = {
  plugins: [vuetify, createPinia()],
  stubs: {
    VChart: {
      name: 'VChart',
      props: ['option', 'autoresize'],
      template: '<div data-testid="v-chart-stub" />',
    },
  },
}

describe('InclusionRuleTreemap', () => {
  it('renders an empty state when treemap is null', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: { treemap: null, ruleCount: 3 },
    })

    expect(wrapper.find('[data-testid=inclusion-treemap-empty]').exists()).toBe(true)
    expect(wrapper.find('[data-testid=inclusion-treemap]').exists()).toBe(false)
  })

  it('renders the treemap container when children are present', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: {
        treemap: {
          name: 'Everyone',
          children: [
            { name: '111', size: 800 },
            { name: '110', size: 200 },
            { name: '000', size: 50 },
          ],
        },
        ruleCount: 3,
      },
    })

    expect(wrapper.find('[data-testid=inclusion-treemap]').exists()).toBe(true)
    expect(wrapper.find('[data-testid=v-chart-stub]').exists()).toBe(true)
  })

  it('colours leaves by failed-rule count and lists only the bands present (Atlas 2)', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: {
        treemap: { name: 'Everyone', children: [{ name: '111', size: 5 }, { name: '110', size: 3 }, { name: '000', size: 1 }] },
        ruleCount: 3,
      },
    })

    const text = wrapper.text()
    expect(text).toContain('All rules passed')
    expect(text).toContain('1 rule failed')
    expect(text).toContain('5 or more / all rules failed')
    expect(text).not.toContain('2 rules failed')

    // Leaves get distinct colours from the blue ramp; no in-tile labels
    const option = wrapper.findComponent({ name: 'VChart' }).props('option') as {
      series: { label: { show: boolean }; data: { itemStyle: { color: string } }[] }[]
    }
    const colors = option.series[0]!.data.map(d => d.itemStyle.color)
    expect(new Set(colors).size).toBe(3)
    expect(option.series[0]!.label.show).toBe(false)
  })

  it('shows a "no inclusion rules" legend when ruleCount is 0', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: {
        treemap: { name: 'Everyone', children: [{ name: '', size: 1 }] },
        ruleCount: 0,
      },
    })

    // Treemap container still renders because there are children
    expect(wrapper.find('[data-testid=inclusion-treemap]').exists()).toBe(true)
    expect(wrapper.text()).toContain('No inclusion rules')
  })

  it('renders the empty state when treemap has no children', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: {
        treemap: { name: 'Everyone', children: [] },
        ruleCount: 3,
      },
    })

    expect(wrapper.find('[data-testid=inclusion-treemap-empty]').exists()).toBe(true)
  })

  it('handles a leaf with an empty name (failuresFromName empty-string branch)', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: {
        treemap: { name: 'Everyone', children: [{ name: '', size: 1 }] },
        ruleCount: 3,
      },
    })

    expect(wrapper.find('[data-testid=inclusion-treemap]').exists()).toBe(true)
  })

  it('orders the failure bands and leaves group sizes to the chart', () => {
    const children = ['000001', '000011', '000111', '001111', '011111', '111111']
      .map(name => ({ name, size: 10 }))
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: {
        treemap: { name: 'Everyone', children: [{ name: 'Group', children }] },
        ruleCount: 6,
      },
    })
    const legend = wrapper.findAll('.inclusion-treemap__swatch').map(item => item.text())
    expect(legend).toEqual([
      'All rules passed', '1 rule failed', '2 rules failed', '3–4 rules failed', '5 or more / all rules failed',
    ])
    const group = wrapper.getComponent({ name: 'VChart' }).props('option').series[0].data[0]
    expect(group).not.toHaveProperty('value')
    const ramp = prevalenceRamp()
    expect(group.children.map((leaf: { itemStyle: { color: string } }) => leaf.itemStyle.color))
      .toEqual([ramp[0], ramp[1], ramp[1], ramp[2], ramp[3], ramp[4]])
  })

  it('falls back to numbered rules and escapes group labels without a base population', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: { treemap: { name: 'Everyone', children: [{ name: '10' }] }, ruleCount: 2 },
    })
    const option = wrapper.getComponent({ name: 'VChart' }).props('option')
    const leaf = option.series[0].data[0]
    expect(leaf.value).toBe(0)
    const tooltip = option.tooltip.formatter({ name: 'Group', data: leaf, value: leaf.value })
    expect(tooltip).toContain('Persons: 0 (—)')
    expect(tooltip).toContain('✗ Rule 2')
    expect(option.tooltip.formatter({ name: '<Group>' })).toBe('&lt;Group&gt;')
  })

  it('lists each rule as passed / failed in the tooltip, with count and share', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: {
        treemap: { name: 'Everyone', children: [{ name: '110', size: 1 }] },
        ruleCount: 3,
        ruleNames: ['Age', 'Sex', 'Prior drug'],
        baseCount: 1000,
      },
    })
    const vm = wrapper.vm as unknown as { buildTooltip: (info: { name: string; value: number }) => string }

    const html = vm.buildTooltip({ name: '110', value: 200 })
    expect(html).toContain('Persons: 200 (20.00%)')
    expect(html).toContain('2 passed, 1 failed')
    expect(html).toMatch(/✓<\/strong> Age/)
    expect(html).toContain('✗ Prior drug')
  })

  it('escapes rule names and uses the unit label in the tooltip', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: {
        treemap: { name: 'Everyone', children: [{ name: '1', size: 1 }] },
        ruleCount: 1,
        ruleNames: ['<img src=x onerror=alert(1)>'],
        unitLabel: 'Events',
      },
    })
    const vm = wrapper.vm as unknown as { buildTooltip: (info: { name: string; value: number }) => string }

    const html = vm.buildTooltip({ name: '1', value: 5 })
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
    expect(html).toContain('Events: 5')
  })

  it('emits the hovered leaf and clears it when the pointer leaves', () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global: {
        ...global,
        stubs: {
          VChart: {
            name: 'VChart',
            props: ['option', 'autoresize'],
            emits: ['mouseover', 'mouseout', 'globalout'],
            template: '<div data-testid="v-chart-stub" />',
          },
        },
      },
      props: { treemap: { name: 'Everyone', children: [{ name: '10', size: 7 }] }, ruleCount: 2 },
    })
    const chart = wrapper.findComponent({ name: 'VChart' })

    chart.vm.$emit('mouseover', { data: { _bitString: '10', value: 7 } })
    chart.vm.$emit('mouseover', { data: { name: 'Group 1' } })
    chart.vm.$emit('mouseout')
    chart.vm.$emit('mouseover', { data: { _bitString: '01' } })
    chart.vm.$emit('globalout')
    expect(wrapper.emitted('leaf-hover')).toEqual([
      [{ bits: '10', size: 7 }], [null], [{ bits: '01', size: 0 }], [null],
    ])
  })

  it('mutes only unmatched leaves and restores their colors when selection clears', async () => {
    const wrapper = mount(InclusionRuleTreemap, {
      global,
      props: {
        treemap: { name: 'Everyone', children: [{ name: '11', size: 1 }, { name: '00', size: 2 }] },
        ruleCount: 2,
      },
    })
    const chart = wrapper.getComponent({ name: 'VChart' })
    const colors = () => chart.props('option').series[0].data
      .map((leaf: { itemStyle: { color: string } }) => leaf.itemStyle.color)
    const original = colors()
    expect(wrapper.text()).not.toContain('Not in selection')

    await wrapper.setProps({ selection: { rules: [0], mode: 'any', outcome: 'passed' } })
    expect(wrapper.text()).toContain('Not in selection')
    expect(colors()[0]).toBe(original[0])
    expect(colors()[1]).not.toBe(original[1])
    await wrapper.setProps({ selection: null })
    expect(colors()).toEqual(original)
  })
})
