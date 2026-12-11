<template>
  <AtlasTooltip
    v-if="reason || action"
    :location="location"
  >
    <template #activator="{ props: tipProps }">
      <!-- The span is what makes this work. A disabled control receives no
           pointer events, so a tooltip bound directly to it never opens; the
           wrapper is what the pointer actually hits. While disabled, `title`
           carries the same text for anyone not hovering with a mouse, since
           the tooltip itself renders into an overlay only on hover. -->
      <span
        v-bind="activatorProps(tipProps)"
        :title="reason ? [action, reason].filter(Boolean).join(': ') : undefined"
        class="disabled-reason-tooltip"
        :data-testid="reason ? 'disabled-reason-wrap' : 'action-tooltip-wrap'"
      >
        <slot />
      </span>
    </template>
    <span
      v-if="action"
      class="disabled-reason-tooltip__action"
      data-testid="action-tooltip-action"
    >{{ action }}</span>
    <span
      v-if="reason"
      class="disabled-reason-tooltip__reason"
    >{{ reason }}</span>
  </AtlasTooltip>
  <slot v-else />
</template>

<script setup lang="ts">
import { AtlasTooltip } from '@/components/ui'

withDefaults(
  defineProps<{
    /** Why the control is disabled. Empty while it is enabled. */
    reason?: string
    /**
     * What the control does, for icon-only buttons. Shown on hover and on
     * keyboard focus while enabled, and above `reason` while disabled.
     */
    action?: string
    location?: 'top' | 'bottom' | 'start' | 'end'
  }>(),
  { reason: '', action: '', location: 'bottom' }
)

// The tooltip opens on focus of its activator, but focus lands on the button
// inside the span and focus events do not bubble. focusin/focusout do, so the
// span hands them on to the tooltip's handlers.
function activatorProps(tipProps: Record<string, unknown>): Record<string, unknown> {
  return {
    ...tipProps,
    onFocusin: tipProps.onFocus,
    onFocusout: tipProps.onBlur,
  }
}
</script>

<style scoped>
.disabled-reason-tooltip {
  display: inline-flex;
}
.disabled-reason-tooltip__action {
  display: block;
  font-weight: 600;
}
.disabled-reason-tooltip__reason {
  display: block;
}
</style>
