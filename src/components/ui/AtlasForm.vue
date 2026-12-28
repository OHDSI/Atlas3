<template>
  <v-form
    ref="form"
    v-bind="$attrs"
  >
    <slot />
  </v-form>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { VForm } from 'vuetify/components'

defineOptions({ inheritAttrs: false })
const form = ref<InstanceType<typeof VForm>>()
defineExpose({
  validate: () => form.value!.validate(),
  reset: () => form.value!.reset(),
  resetValidation: () => form.value!.resetValidation(),
})
</script>
