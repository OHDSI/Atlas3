import { describe, it, expect, afterEach } from 'vitest'
import { init, use, type EChartsType } from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TitleComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { applyChartAriaDefaults, installChartA11y } from '@/ui/chart-a11y'

use([BarChart, GridComponent, TitleComponent, SVGRenderer])
installChartA11y()

describe('applyChartAriaDefaults', () => {
  it('enables aria when the option does not set it', () => {
    const option: Record<string, unknown> = { series: [] }
    applyChartAriaDefaults(option)
    expect(option.aria).toEqual({ enabled: true })
  })

  it('keeps an explicit aria setting', () => {
    const option = { aria: { enabled: false } }
    applyChartAriaDefaults(option)
    expect(option.aria).toEqual({ enabled: false })
  })

  it('ignores missing options', () => {
    expect(() => applyChartAriaDefaults(undefined)).not.toThrow()
  })
})

describe('installChartA11y', () => {
  let chart: EChartsType | undefined
  let dom: HTMLDivElement | undefined

  afterEach(() => {
    chart?.dispose()
    dom?.remove()
  })

  it('updates the screen reader description when chart data is cleared or replaced', () => {
    dom = document.createElement('div')
    document.body.appendChild(dom)
    chart = init(dom, null, { renderer: 'svg', width: 400, height: 300 })
    const options = {
      title: { text: 'Gender' },
      xAxis: { type: 'category', data: ['Female', 'Male'] },
      yAxis: { type: 'value' },
      series: [{ name: 'Persons', type: 'bar', data: [120, 80] }],
    }
    chart.setOption(options)

    const label = dom.getAttribute('aria-label') ?? ''
    expect(label).toContain('Gender')
    expect(label).toContain('Female')
    expect(label).toContain('120')

    chart.setOption({}, true)
    expect(dom.hasAttribute('aria-label')).toBe(false)
    expect(dom.hasAttribute('role')).toBe(false)

    chart.setOption(options, true)
    expect(dom.getAttribute('aria-label')).toBe(label)

    chart.setOption({ aria: { label: { description: 'No observations' } } }, true)
    expect(dom.getAttribute('aria-label')).toBe('No observations')

    chart.setOption({ ...options, aria: { enabled: false } }, true)
    expect(dom.hasAttribute('aria-label')).toBe(false)
  })
})
