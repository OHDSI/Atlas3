<template>
  <AtlasForm
    ref="formRef"
    v-model="formValid"
    @submit.prevent="handleSubmit"
  >
    <!-- Tag Group Selector -->
    <AtlasSelect
      v-model="form.selectedGroup"
      :items="tagGroups"
      item-title="name"
      item-value="id"
      :label="t('components.tags.tagGroupLabel').value"
      :rules="groupRules"
      :error="errors.groups"
      variant="outlined"
      return-object
      required
      class="mb-2"
    >
      <template #prepend-inner>
        <AtlasIcon>mdi-folder</AtlasIcon>
      </template>
    </AtlasSelect>

    <!-- Tag Name -->
    <AtlasTextField
      v-model="form.name"
      :label="t('components.tags.tagNameLabel').value"
      :rules="nameRules"
      :error="errors.name"
      variant="outlined"
      required
      class="mb-2"
    />

    <AtlasTextField
      v-model="form.color"
      :label="t('components.tags.colorOptional').value"
      type="color"
      :hint="
        form.selectedGroup
          ? t('components.tags.colorDefaultsHint', { color: form.selectedGroup.color || '#1976D2' }).value
          : t('components.tags.selectGroupFirst').value
      "
      persistent-hint
      :error-messages="errors.color"
      variant="outlined"
      class="mb-2"
    >
      <template #prepend-inner>
        <div
          class="color-preview"
          :style="{ backgroundColor: effectiveColor }"
        />
      </template>
    </AtlasTextField>

    <!-- Advanced Options -->
    <v-expansion-panels
      v-model="showAdvanced"
      class="mb-4"
    >
      <v-expansion-panel>
        <v-expansion-panel-title>
          <AtlasIcon start>
            mdi-cog
          </AtlasIcon>
          {{ t('components.tags.showAdvancedOptions').value }}
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <!-- Icon Field -->
          <AtlasTextField
            v-model="form.icon"
            :label="t('components.tags.iconOptional').value"
            :hint="t('components.tags.iconHint').value"
            persistent-hint
            :error-messages="errors.icon"
            variant="outlined"
            class="mb-2"
          >
            <template #prepend-inner>
              <AtlasIcon v-if="form.icon && isValidIcon">
                {{ form.icon }}
              </AtlasIcon>
            </template>
          </AtlasTextField>

          <!-- Permission Protected -->
          <AtlasCheckbox
            v-model="form.permissionProtected"
            :label="t('components.tags.permissionProtected').value"
            :hint="t('components.tags.permissionProtectedHint').value"
            persistent-hint
            class="mb-2"
          />

          <!-- Description Field -->
          <AtlasTextField
            v-model="form.description"
            :label="t('common.description').value"
            :rows="2"
            multiline
            :error="errors.description"
            variant="outlined"
          />
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>

    <!-- Action Buttons -->
    <div class="d-flex justify-end gap-2">
      <AtlasButton
        variant="ghost"
        :disabled="saving"
        @click="handleCancel"
      >
        {{ t('common.cancel').value }}
      </AtlasButton>
      <AtlasButton
        type="submit"
        :disabled="!formValid"
        :loading="saving"
      >
        {{ t('configuration.tagManagement.createTag').value }}
      </AtlasButton>
    </div>

    <!-- Success/Error Messages -->
    <AtlasAlert
      v-if="successMessage"
      severity="success"
      density="compact"
      :closable="true"
      class="mt-4"
      @close="successMessage = ''"
    >
      {{ successMessage }}
    </AtlasAlert>

    <AtlasAlert
      v-if="errorMessage"
      severity="danger"
      density="compact"
      :closable="true"
      class="mt-4"
      @close="errorMessage = ''"
    >
      {{ errorMessage }}
    </AtlasAlert>
  </AtlasForm>
</template>

<script setup lang="ts">
import { AtlasForm, AtlasAlert, AtlasButton, AtlasCheckbox, AtlasIcon, AtlasSelect, AtlasTextField } from '@/components/ui'
import { ref, computed } from 'vue'
import { tagSchema, type Tag as ConfigTag, type TagGroup } from '@/models/config.types'
import type { Tag } from '@/models/cohort.types'
import { useConfigStore } from '@/stores/config'
import { useI18n } from '@/composables/useI18n'
import { logger } from '@/utils/logger'

interface Props {
  tagGroups: TagGroup[]
}

defineProps<Props>()
const emit = defineEmits<{
  created: [tag: Tag]
  cancel: []
}>()

const { t, tv } = useI18n()
const configStore = useConfigStore()

const formRef = ref()
const formValid = ref(false)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const successMessage = ref('')
const errorMessage = ref('')
const showAdvanced = ref<number | undefined>(undefined)

const form = ref<{
  selectedGroup: TagGroup | null
  name: string
  color: string
  icon: string
  permissionProtected: boolean
  description: string
}>({
  selectedGroup: null,
  name: '',
  color: '',
  icon: '',
  permissionProtected: false,
  description: '',
})

const effectiveColor = computed(() => {
  if (form.value.color) {
    return form.value.color
  }
  if (form.value.selectedGroup?.color) {
    return form.value.selectedGroup.color
  }
  return '#1976D2' // Default primary color
})

const isValidIcon = computed(() => {
  return !form.value.icon || form.value.icon.startsWith('mdi-') || form.value.icon.startsWith('fa-')
})

const nameRules = [
  (v: string) => !!v || tv('components.tags.tagNameRequired'),
  (v: string) =>
    v?.length <= 255 ||
    tv('components.tags.tagNameMaxLength'),
]

const groupRules = [
  (v: TagGroup | null) => !!v || tv('components.tags.tagGroupRequired'),
]

function resetForm() {
  form.value = {
    selectedGroup: null,
    name: '',
    color: '',
    icon: '',
    permissionProtected: false,
    description: '',
  }
  errors.value = {}
  showAdvanced.value = undefined
  formRef.value?.resetValidation()
}

async function handleSubmit() {
  errors.value = {}
  successMessage.value = ''
  errorMessage.value = ''

  if (!form.value.selectedGroup) {
    errors.value.groups = tv('components.tags.tagGroupRequired')
    return
  }

  const tagData: Partial<ConfigTag> = {
    name: form.value.name,
    color: form.value.color || form.value.selectedGroup.color,
    icon: form.value.icon || undefined,
    permissionProtected: form.value.permissionProtected || undefined,
    description: form.value.description || undefined,
    groups: [form.value.selectedGroup],
  }

  const result = tagSchema.safeParse(tagData)

  if (!result.success) {
    result.error.errors.forEach(err => {
      const field = err.path[0] as string
      errors.value[field] = tv(err.message)
    })
    return
  }

  saving.value = true

  try {
    const createdTag = await configStore.createTag(result.data as ConfigTag)

    const cohortTag: Tag = {
      id: createdTag.id,
      name: createdTag.name,
      color: createdTag.color,
      groups: createdTag.groups?.map(({ id, name, color }) => ({ id, name, color })),
    }

    successMessage.value = tv('components.tags.tagCreatedSuccess', { name: createdTag.name })
    emit('created', cohortTag)

    setTimeout(() => {
      resetForm()
      successMessage.value = ''
    }, 2000)
  } catch (error) {
    logger.error('CreateTagForm', 'Failed to create tag', error)
    errorMessage.value =
      error instanceof Error
        ? error.message
        : tv('components.tags.createTagError')
  } finally {
    saving.value = false
  }
}

function handleCancel() {
  resetForm()
  emit('cancel')
}
</script>

<style scoped>
.color-preview {
  width: 24px;
  height: 24px;
  border-radius: 4px;
  border: 1px solid var(--atlas-color-outline-strong);
}

.gap-2 {
  gap: 8px;
}
</style>
