import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { init } from 'echarts'
import { boxPlotChartOptions } from '@/ui/chart-config'

function renderLabels(categories: string[], width: number) {
  const data = categories.map(category => ({
    category,
    min: 10,
    p10: 15,
    p25: 20,
    median: 30,
    p75: 40,
    p90: 45,
    max: 50,
  }))
  const chart = init(null, undefined, { renderer: 'svg', ssr: true, width, height: 280 })
  try {
    chart.setOption({ ...boxPlotChartOptions(data), animation: false })
    const svg = new DOMParser().parseFromString(chart.renderToSVGString(), 'image/svg+xml')
    return Array.from(svg.querySelectorAll('text'), el => el.textContent)
      .join(' ')
      .replace(/\s+/g, ' ')
  } finally {
    chart.dispose()
  }
}

describe('box plot category labels', () => {
  // Use the SVG renderer's fallback text measurement in jsdom.
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  afterAll(() => vi.restoreAllMocks())

  it.each([318, 350, 420, 900])('renders both cohort names at %i px', width => {
    const names = ['ACE inhibitors new users with hypertension', 'Thiazide diuretics new users']
    const labels = renderLabels(names, width)
    for (const name of names) expect(labels).toContain(name)
  })

  it('keeps short and rotated categories visible on narrow charts', () => {
    const deciles = Array.from({ length: 10 }, (_, i) => `${i * 10}-${i * 10 + 9}`)
    for (const names of [['MALE', 'FEMALE'], deciles]) {
      const labels = renderLabels(names, 350)
      for (const name of names) expect(labels).toContain(name)
    }
  })
})
