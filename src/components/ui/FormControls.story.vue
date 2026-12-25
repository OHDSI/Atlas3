<script setup lang="ts">
import { ref } from 'vue'
import {
  AtlasButton, AtlasButtonGroup, AtlasButtonToggle, AtlasCheckbox, AtlasChip, AtlasChipGroup,
  AtlasColorPicker, AtlasCombobox, AtlasDatePicker, AtlasFileInput, AtlasForm, AtlasInlineField,
  AtlasRadio, AtlasSelect, AtlasSlider, AtlasSwitch, AtlasTextField,
} from './index'

const date = ref<Date>()
const threshold = ref(35)
const color = ref('#245483')
const choice = ref('First')
const enabled = ref(true)
const file = ref<InstanceType<typeof AtlasFileInput>>()
const items = ['First', 'All', 'Last']
</script>

<template>
  <Story
    title="Form controls"
    group="components"
  >
    <Variant title="Date and files">
      <AtlasDatePicker
        v-model="date"
        label="From"
        title="Created from"
      />
      <AtlasFileInput
        label="Choose a file"
        show-size
      />
      <AtlasFileInput
        ref="file"
        hidden
        aria-label="Import JSON"
        accept=".json"
      />
      <AtlasButton @click="file?.click()">
        Import JSON
      </AtlasButton>
      <AtlasFileInput
        label="Invalid file"
        error-messages="Choose a JSON file"
      />
    </Variant>
    <Variant title="Inline editing">
      <AtlasInlineField
        kind="title"
        aria-label="Title"
        value="New analysis"
      />
      <AtlasInlineField
        kind="subtitle"
        multiline
        aria-label="Description"
        placeholder="Description"
      />
      <AtlasInlineField
        kind="heading"
        solid
        aria-label="Heading"
        value="Concept set"
      />
      <AtlasInlineField
        kind="title"
        solid
        disabled
        aria-label="Disabled title"
        value="Read only"
      />
    </Variant>
    <Variant title="Field styles">
      <AtlasForm @submit.prevent>
        <AtlasTextField
          chrome="heading"
          placeholder="Person ID"
          aria-label="Person ID"
          variant="plain"
        />
        <AtlasTextField
          chrome="search"
          label="Search"
          prepend-icon="mdi-magnify"
        />
        <AtlasSelect
          chrome="filter"
          :items="items"
          label="Filter"
        />
        <AtlasTextField
          chrome="dense"
          label="Offset"
          type="number"
        />
        <AtlasCombobox
          v-model="choice"
          :items="items"
          label="Pick or enter"
        />
        <AtlasTextField
          label="Required"
          required
          error="This field is required"
        />
      </AtlasForm>
    </Variant>
    <Variant title="Standalone selection">
      <AtlasCheckbox
        v-model="enabled"
        standalone
        label="Selected"
      />
      <AtlasCheckbox
        standalone
        indeterminate
        label="Mixed"
      />
      <AtlasRadio
        standalone
        value="source"
        aria-label="Vocabulary source"
      />
      <AtlasSwitch
        v-model="enabled"
        chrome="contrast"
        label="Enable"
      />
    </Variant>
    <Variant title="Groups">
      <div
        v-for="chrome in ['pill', 'tonal', 'subtle']"
        :key="chrome"
      >
        <AtlasButtonToggle
          v-model="choice"
          mandatory
          :chrome="chrome"
        >
          <AtlasButton
            v-for="item in items"
            :key="item"
            :value="item"
            toggle
          >
            {{ item }}
          </AtlasButton>
        </AtlasButtonToggle>
      </div>
      <AtlasButtonGroup>
        <AtlasButton>Copy</AtlasButton>
        <AtlasButton>Export</AtlasButton>
      </AtlasButtonGroup>
      <AtlasChipGroup v-model="choice">
        <AtlasChip
          v-for="item in items"
          :key="item"
          :value="item"
        >
          {{ item }}
        </AtlasChip>
      </AtlasChipGroup>
    </Variant>
    <Variant title="Slider and color">
      <AtlasSlider
        v-model="threshold"
        label="Threshold"
        thumb-label="always"
      />
      <AtlasColorPicker v-model="color" />
    </Variant>
  </Story>
</template>
