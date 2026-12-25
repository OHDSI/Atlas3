import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import PathwayPathDetails from '@/components/pathway/results/PathwayPathDetails.vue'

describe('PathwayPathDetails', () => {
  it('keeps the path order, labels unknown codes and updates counts on selection', async () => {
    const wrapper = mount(PathwayPathDetails, {
      global: { plugins: [createPinia()] },
      props: {
        eventCodes: [{ code: 2, name: 'Treatment', isCombo: false }],
        colors: (key: string) => key === '2' ? 'blue' : 'orange',
        steps: [],
      },
    })
    expect(wrapper.findAll('tbody tr')).toHaveLength(0)
    await wrapper.setProps({ steps: [
      { code: 2, remain: 1234, remainPct: 100, diff: 0, diffPct: 0 },
      { code: 1, remain: 800, remainPct: 64.83, diff: 434, diffPct: 35.17 },
    ] })
    const rows = wrapper.findAll('tbody tr')
    expect(rows.map(row => row.findAll('td').slice(1).map(cell => cell.text()))).toEqual([
      ['Treatment', (1234).toLocaleString(), '100.0', '0', '0.0'],
      ['1', '800', '64.8', '434', '35.2'],
    ])
    expect(rows.map(row => row.get('.swatch').attributes('style'))).toEqual([
      'background-color: blue;', 'background-color: orange;',
    ])
    await wrapper.setProps({ eventCodes: [{ code: 1, name: 'Follow-up', isCombo: false }] })
    expect(rows[1]!.text()).toContain('Follow-up')
  })
})
