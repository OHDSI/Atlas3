import { afterEach, describe, expect, it } from 'vitest'
import * as echarts from 'echarts'
import { dashboardAgeBarOptions, defaultBarChartOptions } from '@/ui/chart-config'

/**
 * Drives real ECharts, because which bin the tooltip describes is decided by
 * its nearest-point lookup and not by our options alone.
 */
describe('histogram hover', () => {
  let chart: echarts.ECharts | undefined

  afterEach(() => {
    chart?.dispose()
    chart = undefined
  })

  function render(intervalSize: number, offset: number, counts: number[]) {
    const option = dashboardAgeBarOptions({
      intervalSize,
      offset,
      bins: counts.map((countValue, intervalIndex) => ({ intervalIndex, countValue })),
    })
    const instance = echarts.init(document.createElement('div'), undefined, {
      renderer: 'svg',
      width: 600,
      height: 300,
    })
    chart = instance
    instance.setOption({ ...option, animation: false })

    const hovered: unknown[] = []
    instance.on('updateAxisPointer', event => {
      hovered.push((event as { dataIndex?: number }).dataIndex)
    })

    return (xValue: number, yValue: number) => {
      const [x, y] = instance.convertToPixel({ gridIndex: 0 }, [xValue, yValue])
      hovered.length = 0
      instance.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'mousemove', x, y })
      return hovered
    }
  }

  it.each([
    { name: 'whole-year bins', intervalSize: 10, offset: 20 },
    { name: 'fractional bins', intervalSize: 30 / 365.25, offset: 0 },
  ])('selects the bin under the cursor across its full width ($name)', ({ intervalSize, offset }) => {
    const counts = [100, 1, 50, 80]
    const hover = render(intervalSize, offset, counts)

    counts.forEach((_, bin) => {
      for (const position of [0.02, 0.25, 0.5, 0.75, 0.98]) {
        const x = offset + (bin + position) * intervalSize
        // Near the axis and near the top, well above the short second bar.
        expect(hover(x, 0.5), `bin ${bin} at ${position}, bottom`).toEqual([bin])
        expect(hover(x, 95), `bin ${bin} at ${position}, top`).toEqual([bin])
      }
    })
  })

  it('highlights the hovered bar like the bar chart does', () => {
    const counts = [100, 1, 50]
    const shadowed = (instance: echarts.ECharts) =>
      instance
        .getZr()
        .storage.getDisplayList(true)
        .map(el => el.style as { fill?: string; shadowBlur?: number; shadowColor?: string })
        .filter(style => style.shadowBlur)
        .map(({ fill, shadowBlur, shadowColor }) => ({ fill, shadowBlur, shadowColor }))

    const highlightOf = (option: echarts.EChartsCoreOption) => {
      const instance = echarts.init(document.createElement('div'), undefined, {
        renderer: 'svg',
        width: 600,
        height: 300,
      })
      instance.setOption({ ...option, animation: false })
      instance.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: 0 })
      // ECharts applies highlights on its next animation frame. Run it here,
      // as jsdom does not reliably fire requestAnimationFrame between tests.
      instance.getZr().animation.update()
      const styles = shadowed(instance)
      instance.dispose()
      return styles
    }

    const histogram = highlightOf(
      dashboardAgeBarOptions({
        intervalSize: 1,
        offset: 0,
        bins: counts.map((countValue, intervalIndex) => ({ intervalIndex, countValue })),
      })
    )
    expect(histogram).toHaveLength(1)
    expect(histogram).toEqual(
      highlightOf(defaultBarChartOptions({ categories: ['0', '1', '2'], values: counts }))
    )
  })
})
