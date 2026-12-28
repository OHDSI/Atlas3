import { fileURLToPath } from 'node:url'
import { includeIgnoreFile } from '@eslint/compat'
import js from '@eslint/js'
import ts from '@typescript-eslint/eslint-plugin'
import parser from '@typescript-eslint/parser'
import unused from 'eslint-plugin-unused-imports'
import vue from 'eslint-plugin-vue'
import accessibility from 'eslint-plugin-vuejs-accessibility'
import globals from 'globals'

export default [
  includeIgnoreFile(fileURLToPath(new URL('.gitignore', import.meta.url))),
  { ignores: ['public/vendor/**', '**/*.min.js', '**/*.bundle.js'] },
  js.configs.recommended,
  {
    // Services translate failures into user-facing messages. Error.cause
    // requires ES2022, while the application still targets ES2020.
    files: ['src/services/**/*.ts'],
    rules: { 'preserve-caught-error': 'off' },
  },
  ...ts.configs['flat/recommended'],
  ...vue.configs['flat/recommended'],
  ...accessibility.configs['flat/recommended'],
  {
    files: ['**/*.{js,jsx,cjs,mjs,ts,tsx,cts,mts,vue}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: { parser },
    },
    plugins: { 'unused-imports': unused },
    rules: {
      // Vue-specific adjustments
      'vue/valid-v-slot': ['error', { allowModifiers: true }],

      // Catch stray console/debugger (logger.ts has eslint-disable)
      'no-console': 'warn',
      'no-debugger': 'warn',

      // Unused imports plugin (better handling than default no-unused-vars)
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'unused-imports/no-unused-imports': 'warn',
      'unused-imports/no-unused-vars': [
        'warn',
        { vars: 'all', varsIgnorePattern: '^_', args: 'after-used', argsIgnorePattern: '^_', caughtErrors: 'none' },
      ],

      // TypeScript handles these better
      'no-undef': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',

      // Allow flexibility in Vue component organization
      'vue/component-api-style': 'off',
      'vue/one-component-per-file': 'off',

      // Allow mutations on props when using shared reactive objects (Pinia stores).
      // With modern Vue 3 + Pinia, direct mutations on object references passed as props
      // are idiomatic and reactive. The strict no-mutating-props rule conflicts with
      // this pattern, so we disable it completely.
      'vue/no-mutating-props': 'off',

      // Atlas UI library — Phase 1 + 2 wrappers shipped, severity at 'warn'.
      // Uses vue/no-restricted-html-elements (NOT no-restricted-component-names) because
      // Vuetify components are globally auto-imported via vite-plugin-vuetify and appear
      // in templates as elements, not as locally-registered component names.
      // Names without a corresponding Atlas* wrapper yet are NOT listed (they get added
      // back as their wrappers ship): v-card (no semantic gap — AtlasCard exists but is
      // a styled composite, not a 1:1 v-card replacement), v-data-table (Phase 4).
      // Existing raw-Vuetify callsites surface as warnings; CI does not fail on warnings —
      // migration is opportunistic.
      'vue/no-restricted-html-elements': ['warn',
        { element: 'v-form', message: 'Use AtlasForm from @/components/ui' },
        { element: 'VForm', message: 'Use AtlasForm from @/components/ui' },
        { element: 'v-checkbox-btn', message: 'Use AtlasCheckbox standalone from @/components/ui' },
        { element: 'VCheckboxBtn', message: 'Use AtlasCheckbox standalone from @/components/ui' },
        { element: 'v-btn-toggle', message: 'Use AtlasButtonToggle from @/components/ui' },
        { element: 'VBtnToggle', message: 'Use AtlasButtonToggle from @/components/ui' },
        { element: 'v-btn-group', message: 'Use AtlasButtonGroup from @/components/ui' },
        { element: 'VBtnGroup', message: 'Use AtlasButtonGroup from @/components/ui' },
        { element: 'v-chip-group', message: 'Use AtlasChipGroup from @/components/ui' },
        { element: 'VChipGroup', message: 'Use AtlasChipGroup from @/components/ui' },
        { element: 'v-slider', message: 'Use AtlasSlider from @/components/ui' },
        { element: 'VSlider', message: 'Use AtlasSlider from @/components/ui' },
        { element: 'v-color-picker', message: 'Use AtlasColorPicker from @/components/ui' },
        { element: 'VColorPicker', message: 'Use AtlasColorPicker from @/components/ui' },
        { element: 'v-combobox', message: 'Use AtlasCombobox from @/components/ui' },
        { element: 'VCombobox', message: 'Use AtlasCombobox from @/components/ui' },
        { element: 'v-file-input', message: 'Use AtlasFileInput from @/components/ui' },
        { element: 'VFileInput', message: 'Use AtlasFileInput from @/components/ui' },
        { element: 'v-date-picker', message: 'Use AtlasDatePicker from @/components/ui' },
        { element: 'VDatePicker', message: 'Use AtlasDatePicker from @/components/ui' },
        { element: 'input', message: 'Use AtlasTextField, AtlasInlineField, AtlasRadio or AtlasFileInput from @/components/ui' },
        { element: 'textarea', message: 'Use AtlasTextField multiline or AtlasInlineField multiline from @/components/ui' },
        { element: 'v-btn',          message: 'Use <AtlasButton> from @/components/ui' },
        { element: 'v-textarea', message: 'Use AtlasTextField multiline from @/components/ui' },
        { element: 'v-text-field',   message: 'Use <AtlasTextField> from @/components/ui' },
        { element: 'v-select',       message: 'Use <AtlasSelect> from @/components/ui' },
        { element: 'v-autocomplete', message: 'Use <AtlasAutocomplete> from @/components/ui' },
        { element: 'v-checkbox',     message: 'Use <AtlasCheckbox> from @/components/ui' },
        { element: 'v-switch',       message: 'Use <AtlasSwitch> from @/components/ui' },
        { element: 'v-radio',        message: 'Use <AtlasRadio> from @/components/ui' },
        { element: 'v-radio-group',  message: 'Use <AtlasRadioGroup> from @/components/ui' },
        { element: 'v-chip',         message: 'Use <AtlasChip> from @/components/ui' },
        { element: 'v-dialog',       message: 'Use <AtlasDialog> from @/components/ui' },
        { element: 'v-alert',        message: 'Use <AtlasAlert> from @/components/ui' },
        { element: 'v-snackbar',     message: 'Use <AtlasSnackbar> from @/components/ui' },
        { element: 'v-data-table',   message: 'Use <AtlasDataTable> from @/components/ui' },
        // Tier B canonical wrappers — added as a regression guard. After Sweep 1
        // there should be near-zero raw usages of these in the codebase.
        { element: 'v-tooltip',           message: 'Use <AtlasTooltip> from @/components/ui' },
        { element: 'v-menu',              message: 'Use <AtlasMenu> from @/components/ui' },
        { element: 'v-tabs',              message: 'Use <AtlasTabs> from @/components/ui' },
        { element: 'v-tab',               message: 'Use <AtlasTab> from @/components/ui' },
        { element: 'v-list',              message: 'Use <AtlasList> from @/components/ui' },
        { element: 'v-list-item',         message: 'Use <AtlasListItem> from @/components/ui' },
        { element: 'v-divider',           message: 'Use <AtlasDivider> from @/components/ui' },
        { element: 'v-progress-linear',   message: 'Use <AtlasProgressLinear> from @/components/ui' },
        { element: 'v-progress-circular', message: 'Use <AtlasProgressCircular> from @/components/ui' },
        { element: 'v-skeleton-loader',   message: 'Use <AtlasSkeleton> from @/components/ui' },
        { element: 'v-pagination',        message: 'Use <AtlasPagination> from @/components/ui' },
        { element: 'v-avatar',            message: 'Use <AtlasAvatar> from @/components/ui' },
        { element: 'v-badge',             message: 'Use <AtlasBadge> from @/components/ui' },
        { element: 'v-banner',            message: 'Use <AtlasBanner> from @/components/ui' },
        { element: 'v-spacer',            message: 'Use <AtlasSpacer> from @/components/ui' },
        { element: 'v-row',               message: 'Use <AtlasRow> from @/components/ui' },
        { element: 'v-col',               message: 'Use <AtlasCol> from @/components/ui' },
        { element: 'v-container',         message: 'Use <AtlasContainer> from @/components/ui' },
        { element: 'v-icon',              message: 'Use <AtlasIcon> from @/components/ui' },
      ],

      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['@/services/webapi', '@/services/webapi.ts'],
          message: 'webapi.ts was split by domain — import from the specific service (cohort-definition, report, pathway, incidence-rate, concept-search, source, …)',
        }],
      }],
    },
  },
  {
    // autofocus on an inline-edit field the user just opened is the WCAG
    // dialog pattern; the rule targets page-load focus hijacking.
    files: ['src/components/cohort-editor/**/*.{vue,ts}'],
    rules: {
      'vuejs-accessibility/no-autofocus': 'off',
    },
  },
  {
    // Allow console in tests, scripts, the npx CLI, dev plugins, and the Stryker
    // config (which logs its computed mutate scope on load)
    files: ['tests/**/*', 'scripts/**/*', 'bin/**/*', 'plugins-dev/**/*', 'stryker.conf.mjs'],
    rules: {
      'no-console': 'off',
      // Allow any in tests for mocking purposes
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    // Plugins are loaded as single-spa parcels with their own Vuetify
    // and bundle. They can't import the host's Atlas* wrappers from
    // @/components/ui across the parcel boundary, so they use raw
    // Vuetify elements directly. The chat panel renders sanitised
    // markdown via DOMPurify, so v-html is intentional and safe.
    files: ['plugins-dev/**/*.{vue,ts,tsx}'],
    rules: {
      'vue/no-restricted-html-elements': 'off',
      'vue/no-v-html': 'off',
    },
  },
  {
    // Death, Measurement, Observation, Window and Period mirror the circe-be
    // Java model names exactly; renaming them would misalign with the domain.
    files: ['src/components/circe/**/*.vue'],
    rules: {
      'vue/multi-word-component-names': 'off',
    },
  },
  {
    files: ['src/components/ui/**/*.{vue,ts}'],
    rules: {
      'vue/no-restricted-html-elements': 'off',
      'no-restricted-imports': 'off',
      // Histoire story files are named after their subject (Tokens.story.vue).
      // The `.story` suffix is not counted as a word, so single-word subjects
      // trip the rule. Stories are not shipped components.
      'vue/multi-word-component-names': 'off',
    },
  },
]
