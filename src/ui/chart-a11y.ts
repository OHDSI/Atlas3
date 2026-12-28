/**
 * Screen reader support for ECharts.
 *
 * Charts render to a canvas, which assistive technology cannot read. ECharts'
 * aria component writes a generated description of the chart (title, series,
 * and their leading data values) into an aria-label on the chart container.
 * It is off by default, so a global preprocessor turns it on for every chart
 * that does not set `aria` itself.
 */
import { registerPostUpdate, registerPreprocessor, use } from 'echarts/core'
import { AriaComponent, type AriaComponentOption } from 'echarts/components'

type RawOption = { aria?: unknown } & Record<string, unknown>

export function applyChartAriaDefaults(option: RawOption | null | undefined): void {
  if (!option || typeof option !== 'object') return
  if (option.aria !== undefined) return
  option.aria = { enabled: true }
}

let installed = false

export function installChartA11y(): void {
  if (installed) return
  installed = true
  use([AriaComponent])
  registerPreprocessor(option => applyChartAriaDefaults(option as RawOption))

  // ECharts leaves the previous description in place when it skips labeling.
  // Track its last label so we never clear a replacement supplied by the host.
  const labels = new WeakMap<HTMLElement, string>()
  registerPostUpdate((model, api) => {
    const dom = api.getDom()
    const aria = model.option.aria as AriaComponentOption | undefined
    const label = dom.getAttribute('aria-label')
    const enabled = aria?.enabled && aria.label?.enabled !== false
    if (enabled && (model.getSeriesCount() > 0 || aria.label?.description)) {
      if (label) labels.set(dom, label)
    } else if (labels.get(dom) === label) {
      dom.removeAttribute('aria-label')
      if (dom.getAttribute('role') === 'img') dom.removeAttribute('role')
      labels.delete(dom)
    }
  })
}
