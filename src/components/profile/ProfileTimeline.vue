<template>
  <AtlasCard padding="md">
    <div class="section-header">
      <div class="section-header__title-row">
        <span class="text-eyebrow">{{ t('components.profileTimeline.eyebrow').value }}</span>
        <span class="section-header__rule" />
        <h2 class="section-title">
          {{ t('components.profileTimeline.title').value }}
        </h2>
      </div>
      <div
        class="section-header__actions time-range"
        data-test="profile-time-range"
      >
        <span
          id="profile-time-range-label"
          class="time-range__label"
        >
          {{ t('components.profileTimeline.timeRange').value }}
        </span>
        <AtlasButtonToggle
          :model-value="activePreset"
          variant="outlined"
          density="compact"
          divided
          aria-labelledby="profile-time-range-label"
          @update:model-value="applyPreset"
        >
          <AtlasButton
            v-for="preset in presets"
            :key="preset.key"
            toggle
            size="sm"
            :value="preset.key"
            :data-test="`profile-time-range-${preset.key}`"
          >
            {{ preset.label }}
          </AtlasButton>
        </AtlasButtonToggle>
        <AtlasButton
          :variant="selecting ? 'tonal' : 'secondary'"
          size="sm"
          icon="mdi-arrow-expand-horizontal"
          :aria-pressed="selecting"
          data-test="profile-time-range-select"
          @click="toggleSelecting"
        >
          {{ t('components.profileTimeline.selectOnChart').value }}
        </AtlasButton>
      </div>
    </div>
    <div class="section-body">
      <p
        v-if="selecting"
        class="time-range__hint"
        data-test="profile-time-range-hint"
      >
        {{ t('components.profileTimeline.selectOnChartHint').value }}
      </p>
      <div class="profile-timeline__filters">
        <ProfileFilterChips />
        <AtlasChip
          v-if="store.dateRange"
          closable
          tone="primary"
          size="sm"
          data-test="profile-daterange-chip"
          @close="store.setDateRange(null)"
        >
          {{ t('components.profileTimeline.dayRange', { start: store.dateRange[0], end: store.dateRange[1] }).value }}
        </AtlasChip>
      </div>
      <div
        class="profile-timeline"
        data-test="profile-timeline"
      >
        <v-chart
          ref="chartRef"
          class="chart"
          :option="option"
          autoresize
          @brushend="onBrush"
        />
      </div>
    </div>
  </AtlasCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTimelineFilters, type TimelinePoint } from '@/composables/useTimelineFilters'
import { useProfileStore } from '@/stores/profile'
import { useThemeStore } from '@/stores/theme'
import { useI18n } from '@/composables/useI18n'
import { DEFAULT_HIGHLIGHT_COLOR } from '@/models/profile.types'
import { AtlasButtonToggle, AtlasButton, AtlasCard, AtlasChip } from '@/components/ui'
import { tokens } from '@/ui/tokens'
import ProfileFilterChips from '@/components/profile/ProfileFilterChips.vue'

const { t, tv } = useI18n()
const store = useProfileStore()
const themeStore = useThemeStore()
const { chartSeries, axisExtent, axisDomains } = useTimelineFilters()
const chartRef = ref<{ dispatchAction: (action: Record<string, unknown>) => void } | null>(null)
const selecting = ref(false)

type PresetKey = 'all' | 'days30' | 'year1'

const PRESET_RANGES: Record<Exclude<PresetKey, 'all'>, [number, number]> = {
  days30: [-30, 30],
  year1: [-365, 365],
}

const presets = computed<Array<{ key: PresetKey; label: string }>>(() => [
  { key: 'all', label: t('components.profileTimeline.allTime').value },
  { key: 'days30', label: t('components.profileTimeline.days30').value },
  { key: 'year1', label: t('components.profileTimeline.year1').value },
])

const activePreset = computed<PresetKey | null>(() => {
  const range = store.dateRange
  if (!range) return 'all'
  for (const [key, [from, to]] of Object.entries(PRESET_RANGES)) {
    if (range[0] === from && range[1] === to) return key as PresetKey
  }
  return null
})

function applyPreset(key: PresetKey | null | undefined) {
  if (!key) return
  if (key === 'all') {
    store.setDateRange(null)
  } else {
    store.setDateRange([...PRESET_RANGES[key]])
  }
}

function setSelecting(on: boolean) {
  selecting.value = on
  chartRef.value?.dispatchAction({
    type: 'takeGlobalCursor',
    key: 'brush',
    brushOption: on ? { brushType: 'lineX', brushMode: 'single' } : { brushType: false },
  })
}

function toggleSelecting() {
  setSelecting(!selecting.value)
}

// Minimum pixel width for point-style records so they remain
// clickable / visible. Mirrors `minBoxPix` in Atlas's profileChart.js.
const MIN_BOX_PX = 5
const BAR_HEIGHT_PX = 8
// Share of a domain row that jittered events may spread across.
const JITTER_BAND_SHARE = 0.8

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Events left out of a highlight, while at least one is highlighted. They stay
// visible for context, but grey and see-through so the colours stand out.
const DIMMED_COLOR = 'rgba(150, 150, 150, 0.3)'

function isHighlighted(pt: TimelinePoint): boolean {
  return pt.color !== DEFAULT_HIGHLIGHT_COLOR
}

const anyHighlighted = computed(() =>
  chartSeries.value.some(d => d.points.some(isHighlighted))
)

function pointColor(pt: TimelinePoint): string {
  if (isHighlighted(pt)) return pt.color
  return anyHighlighted.value ? DIMMED_COLOR : pt.domainColor
}

// ECharts paints a series' data in order, so highlighted events go last and
// land on top of the dense rest. The sort is stable: order is kept otherwise.
function paintOrder(points: TimelinePoint[]): TimelinePoint[] {
  if (!anyHighlighted.value) return points
  return [...points].sort((a, b) => Number(isHighlighted(a)) - Number(isHighlighted(b)))
}

interface SeriesDatum {
  name: string
  value: [number, number | null, string, number]
  isRange: boolean
}

const option = computed(() => {
  const { min, max } = store.dateRange
    ? { min: store.dateRange[0], max: store.dateRange[1] }
    : axisExtent.value
  return {
    grid: { left: 120, right: 24, top: 16, bottom: 60 },
    xAxis: {
      type: 'value',
      name: tv('components.profileTimeline.axisDay'),
      nameGap: 24,
      nameLocation: 'middle',
      min,
      max,
    },
    yAxis: { type: 'category', data: axisDomains.value },
    tooltip: {
      trigger: 'item',
      formatter: (p: { data?: SeriesDatum }) => {
        const d = p.data
        if (!d) return ''
        const [start, end] = d.value
        const range =
          d.isRange && typeof end === 'number'
            ? `Day ${start} → Day ${end} (${end - start}d)`
            : `Day ${start}`
        return `${escapeHtml(d.name)}<br/>${range}`
      },
    },
    // Brushing is started from the labelled "Select on chart" button; the
    // ECharts toolbox icon it replaces was too small to discover.
    toolbox: { show: false },
    brush: { toolbox: [], xAxisIndex: 0 },
    series: chartSeries.value.map((d, i) => ({
      name: d.domain,
      type: 'custom' as const,
      clip: true,
      encode: { x: [0, 1], y: 2, tooltip: [0, 1] },
      renderItem: (
        _params: unknown,
        api: {
          value: (i: number) => number | string
          coord: (pt: [number, number | string]) => [number, number]
          size: (data: [number, number]) => [number, number]
          style: (extra?: Record<string, unknown>) => Record<string, unknown>
        },
      ) => {
        const startDay = api.value(0) as number
        const endRaw = api.value(1)
        const yCat = api.value(2) as string
        const jitter = api.value(3) as number
        const [xStart, yCenter] = api.coord([startDay, yCat])
        const rowHeight = api.size([0, 1])[1]
        const spread = Math.max(0, rowHeight * JITTER_BAND_SHARE - BAR_HEIGHT_PX)
        const yPix = yCenter + jitter * spread
        const hasRange = typeof endRaw === 'number' && endRaw > startDay
        const xEnd = hasRange ? api.coord([endRaw as number, yCat])[0] : xStart
        const width = Math.max(MIN_BOX_PX, xEnd - xStart)
        return {
          type: 'rect',
          shape: {
            x: hasRange ? xStart : xStart - MIN_BOX_PX / 2,
            y: yPix - BAR_HEIGHT_PX / 2,
            width,
            height: BAR_HEIGHT_PX,
          },
          style: api.style(),
        }
      },
      data: paintOrder(d.points).map<SeriesDatum>(pt => ({
        name: pt.conceptName,
        value: [pt.startDay, pt.endDay, d.domain, pt.jitter],
        isRange: pt.isRange,
        itemStyle: {
          color: pointColor(pt),
        },
      })),
      markLine:
        i === 0
          ? {
              symbol: 'none',
              silent: true,
              // '#888' clears the 3:1 mark floor on the dark surface (5.10:1) as-is.
              // '#666' is a text label and only reaches 3.15:1 there, so dark swaps
              // to the on-surface-variant token (7.05:1); light stays '#666'.
              lineStyle: { color: '#888', type: 'dashed', width: 1 },
              label: {
                formatter: tv('components.profileTimeline.cohortEntry'),
                position: 'insideEndTop',
                color: themeStore.resolved === 'dark' ? tokens.colorDark.onSurfaceVariant : '#666',
              },
              data: [{ xAxis: 0 }],
            }
          : undefined,
    })),
  }
})

function onBrush(e: { areas?: Array<{ coordRange?: [number, number] }> }) {
  const range = e.areas?.[0]?.coordRange
  if (range && range.length === 2) {
    store.setDateRange([Math.floor(range[0]), Math.ceil(range[1])])
    // The axis now spans the selection, so the brush rectangle would cover the
    // whole plot; clearing it fires `brush`, not `brushend`, so no loop.
    chartRef.value?.dispatchAction({ type: 'brush', areas: [] })
  } else {
    store.setDateRange(null)
  }
  if (selecting.value) setSelecting(false)
}

defineExpose({ onBrush })
</script>

<style scoped>
.section-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
}
.section-header__title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.section-header__rule {
  width: 28px;
  height: 2px;
  background-color: rgb(var(--v-theme-orange));
  border-radius: 2px;
}
.section-title {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.2;
  margin: 0;
}
.section-header__actions {
  margin-left: auto;
}
.time-range {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.time-range__label {
  font-size: 13px;
  font-weight: 600;
}
.time-range__hint {
  font-size: 13px;
  margin: 0 0 8px;
  color: rgb(var(--v-theme-on-surface-variant));
}

.profile-timeline__filters {
  margin-bottom: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.profile-timeline {
  height: 320px;
  width: 100%;
}
.chart {
  height: 100%;
  width: 100%;
}
</style>
