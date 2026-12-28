<template>
  <component
    :is="isPagePresentation ? 'div' : AtlasSideSheet"
    v-bind="drawerProps"
    :class="{ 'cs-editor__page': isPagePresentation }"
    @update:model-value="onDrawerModelValueChange"
  >
    <div class="cs-editor__shell">
      <aside
        class="cs-editor__rail"
        aria-hidden="true"
      >
        <div class="cs-editor__rail-text">
          {{ drawerRailLabel }}
        </div>
      </aside>

      <div class="cs-editor h-100 d-flex flex-column cs-editor__content">
        <!-- Modern editor header: eyebrow + accent rule + inline-edit
           title (replaces the legacy v-card-title with grey border).
           Actions are pushed to a single action row aligned with the
           title block. -->
        <header class="cs-editor__header">
          <div class="cs-editor__title-block">
            <div class="cs-editor__eyebrow-row">
              <span class="text-eyebrow">{{ eyebrowText }}</span>
              <span class="cs-editor__accent-rule" />
            </div>
            <AtlasForm
              v-model="formValid"
              @submit.prevent
            >
              <AtlasInlineField
                kind="heading"
                solid
                :value="form.name"
                class="cs-editor__title-input"
                :placeholder="
                  t('cs.manager.untitledPlaceholder').value
                "
                :disabled="loading || isPreviewing"
                :aria-label="t('columns.name').value"
                @input="onTitleInput"
              />
              <p
                v-if="nameError"
                class="cs-editor__title-error"
              >
                {{ nameError }}
              </p>
            </AtlasForm>
            <AssetAuthorship
              v-if="authorship"
              v-bind="authorship"
              class="cs-editor__authorship"
            />
          </div>

          <div class="cs-editor__actions">
            <AtlasTooltip
              v-if="!embedded"
              :text="t('common.tags').value"
              location="bottom"
            >
              <template #activator="{ props: tooltipProps }">
                <AtlasBadge
                  v-bind="tooltipProps"
                  :content="selectedTags.length"
                  :model-value="selectedTags.length > 0"
                  color="primary"
                  offset-x="6"
                  offset-y="6"
                >
                  <AtlasIconButton
                    icon="mdi-tag-multiple"
                    data-testid="cs-editor-tags-btn"
                    v-bind="{ ariaLabel: t('common.tags').value }"
                    variant="text"
                    size="sm"
                    :disabled="loading || !!store.previewVersion"
                    @click="showTagsDialog = true"
                  />
                </AtlasBadge>
              </template>
            </AtlasTooltip>

            <AtlasTooltip
              v-if="!embedded && isEditMode && props.conceptSet?.id"
              :text="t('components.access.configureAccess').value"
              location="bottom"
            >
              <template #activator="{ props: tooltipProps }">
                <EntityAccessLockButton
                  v-bind="{ ...tooltipProps, ariaLabel: t('components.access.configureAccess').value }"
                  size="sm"
                  data-testid="cs-editor-access-btn"
                  @click="showAccessDialog = true"
                />
              </template>
            </AtlasTooltip>

            <AtlasTooltip
              v-if="!embedded && isEditMode && props.conceptSet?.id"
              :text="versionHistoryLabel"
              location="bottom"
            >
              <template #activator="{ props: tooltipProps }">
                <AtlasBadge
                  v-bind="tooltipProps"
                  :content="versionCount"
                  :model-value="versionCount > 0"
                  color="primary"
                  offset-x="6"
                  offset-y="6"
                >
                  <AtlasIconButton
                    icon="mdi-history"
                    v-bind="{ ariaLabel: versionHistoryLabel }"
                    variant="text"
                    size="sm"
                    data-testid="cs-editor-versions-btn"
                    @click="showVersionsDialog = true"
                  />
                </AtlasBadge>
              </template>
            </AtlasTooltip>

            <!-- AI agent history — shown only once an agent has worked on
                 this concept set through WebAPI's MCP server. -->
            <AtlasTooltip
              v-if="!embedded && isEditMode && agentProvenance.count.value > 0"
              :text="t('components.agentProvenance.title').value"
              location="bottom"
            >
              <template #activator="{ props: tooltipProps }">
                <AtlasBadge
                  v-bind="tooltipProps"
                  :content="agentProvenance.count.value"
                  color="primary"
                  offset-x="6"
                  offset-y="6"
                >
                  <AtlasIconButton
                    icon="mdi-robot-outline"
                    data-testid="cs-editor-agent-provenance-btn"
                    v-bind="{ ariaLabel: t('components.agentProvenance.title').value }"
                    variant="text"
                    size="sm"
                    @click="openAgentProvenanceDialog"
                  />
                </AtlasBadge>
              </template>
            </AtlasTooltip>

            <AtlasIconButton
              v-if="isPreviewing"
              icon="mdi-undo"
              v-bind="{ ariaLabel: t('common.backToCurrent').value }"
              variant="text"
              size="sm"
              @click="emit('back-to-current')"
            />

            <AtlasMenu>
              <template #activator="{ props: menuProps }">
                <AtlasIconButton
                  v-bind="{ ...menuProps, ariaLabel: t('common.export').value }"
                  icon="mdi-tools"
                  variant="text"
                  size="sm"
                  data-testid="cs-editor-actions-menu"
                />
              </template>
              <AtlasList
                density="compact"
                min-width="250"
              >
                <AtlasListItem
                  data-testid="cs-editor-download-json"
                  prepend-icon="mdi-download"
                  :title="t('cohortDefinitions.cohortDefinitionManager.panels.json').value"
                  :subtitle="t('common.downloadFile').value"
                  @click="downloadExpressionJson"
                />
                <AtlasListItem
                  data-testid="cs-editor-copy-json"
                  prepend-icon="mdi-clipboard-text-outline"
                  :title="t('common.copyToClipboard').value"
                  :subtitle="t('cohortDefinitions.cohortDefinitionManager.panels.json').value"
                  @click="copyExpressionJson"
                />
                <AtlasListItem
                  data-testid="cs-editor-view-json"
                  prepend-icon="mdi-code-json"
                  :title="t('components.cohortBuilder.jsonViewEdit').value"
                  :subtitle="t('cs.manager.importJson').value"
                  @click="showExpressionJsonDialog = true"
                />
                <template v-if="!isPreviewing">
                  <AtlasListItem
                    data-testid="cs-editor-paste-ids"
                    prepend-icon="mdi-clipboard-text-outline"
                    :title="t('cs.manager.pasteIds').value"
                    :subtitle="t('cs.manager.pasteIdsMenuSubtitle').value"
                    @click="showPasteDialog = true"
                  />
                  <AtlasListItem
                    data-testid="cs-editor-import-source-codes"
                    prepend-icon="mdi-barcode-scan"
                    :title="t('cs.manager.importSourceCodesButton').value"
                    :subtitle="t('cs.manager.importSourceCodesMenuSubtitle').value"
                    @click="showSourceCodeDialog = true"
                  />
                  <AtlasListItem
                    data-testid="cs-editor-import-json"
                    prepend-icon="mdi-code-json"
                    :title="t('cs.manager.importJson').value"
                    :subtitle="t('cs.manager.importJsonMenuSubtitle').value"
                    @click="showJsonDialog = true"
                  />
                  <AtlasListItem
                    v-if="embedded"
                    data-testid="cs-editor-import-repository"
                    prepend-icon="mdi-database-import-outline"
                    :title="t('cs.manager.importFromRepository').value"
                    :subtitle="t('cs.manager.importFromRepositoryMenuSubtitle').value"
                    @click="showRepositoryPicker = true"
                  />
                  <AtlasListItem
                    data-testid="cs-editor-optimize-menu-item"
                    prepend-icon="mdi-auto-fix"
                    :title="t('cs.manager.optimize').value"
                    :disabled="optimizeDisabled"
                    @click="showOptimizeDialog = true"
                  />
                </template>
              </AtlasList>
            </AtlasMenu>

            <AtlasButton
              variant="ghost"
              data-testid="cs-editor-close-btn"
              @click="onClose"
            >
              {{ t('common.close') }}
            </AtlasButton>

            <UnsavedChangesIndicator
              v-if="showUnsavedIndicator"
              data-testid="cs-editor-unsaved-indicator"
            />
            <DisabledReasonTooltip :reason="isPreviewing && canWrite ? '' : saveDisabledReason">
              <AtlasButton
                :disabled="loading || (isPreviewing ? !canWrite : !formValid || !canSubmit || !hasChangesToSave)"
                :loading="loading"
                data-testid="cs-editor-primary-btn"
                @click="embedded ? onApply() : isPreviewing ? requestSavePreviewAsCurrent() : onSave()"
              >
                {{
                  embedded
                    ? t('common.apply')
                    : isPreviewing
                      ? t('common.saveAsCurrentVersion')
                      : isEditMode
                        ? t('common.save')
                        : t('common.create')
                }}
              </AtlasButton>
            </DisabledReasonTooltip>
          </div>
        </header>

        <div class="cs-editor__main">
          <!-- Tabs rail: same shared treatment as the outer page tabs.
           Hidden (not unmounted) while a concept detail is open so the
           active tab's state, e.g. search results, survives going back. -->
          <nav
            v-show="!viewingConcept"
            class="page-tabs-rail cs-editor__tabs-rail"
          >
            <AtlasTabs
              v-model="activeTab"
              align-tabs="start"
              density="comfortable"
              color="primary"
              slider-color="primary"
              bg-color="transparent"
              class="page-tabs"
            >
              <AtlasTab value="selected">
                <AtlasIcon
                  start
                  icon="mdi-checkbox-marked-circle-outline"
                />
                {{ t('cs.manager.tabs.selected') }}
                <AtlasChip
                  size="sm"
                  tone="primary"
                  class="cs-editor__tab-count"
                >
                  {{ itemCount }}
                </AtlasChip>
              </AtlasTab>
              <AtlasTab value="included">
                <AtlasIcon
                  start
                  icon="mdi-family-tree"
                />
                {{ t('cs.manager.tabs.included') }}
                <AtlasChip
                  size="sm"
                  tone="primary"
                  class="cs-editor__tab-count"
                >
                  {{ store.includedLoading ? '…' : store.includedItems.length }}
                </AtlasChip>
              </AtlasTab>
              <AtlasTab value="source-codes">
                <AtlasIcon
                  start
                  icon="mdi-barcode-scan"
                />
                {{ t('cs.manager.tabs.sourceCodes') }}
                <AtlasChip
                  v-if="store.sourceCodeLoading || store.sourceCodesResolved"
                  size="sm"
                  tone="primary"
                  class="cs-editor__tab-count"
                  data-testid="cs-editor-source-codes-count"
                >
                  {{ store.sourceCodeLoading ? '…' : store.sourceCodeItems.length }}
                </AtlasChip>
              </AtlasTab>
              <AtlasTab value="search">
                <AtlasIcon
                  start
                  icon="mdi-magnify"
                />
                {{ t('search.tabs.search') }}
              </AtlasTab>
              <AtlasTab value="recommend">
                <AtlasIcon
                  start
                  icon="mdi-lightbulb-on-outline"
                />
                {{ t('cs.manager.tabs.recommend') }}
              </AtlasTab>
              <AtlasTab value="compare">
                <AtlasIcon
                  start
                  icon="mdi-compare"
                />
                {{ t('cs.browser.compare.compare') }}
              </AtlasTab>
            </AtlasTabs>
          </nav>

          <div
            v-show="!viewingConcept"
            class="cs-editor__body"
          >
            <v-window v-model="activeTab">
              <!-- Selected Concepts Tab -->
              <v-window-item value="selected">
                <AtlasAlert
                  v-if="missingConceptIds.length > 0"
                  severity="warning"
                  :title="t('cs.manager.missingConceptsTitle').value"
                  class="mb-3"
                  data-testid="cs-editor-missing-concepts"
                >
                  {{
                    t('cs.manager.missingConceptsMessage', { sourceKey, count: missingConceptIds.length, ids: missingConceptIds.join(', ') }).value
                  }}
                </AtlasAlert>
                <ConceptSetTable
                  :items="store.currentSet?.items || []"
                  :loading="false"
                  :source-key="sourceKey"
                  @toggle:descendants="onToggleDescendants"
                  @toggle:mapped="onToggleMapped"
                  @toggle:exclude="onToggleExclude"
                  @remove="onRemoveFromSet"
                  @view-concept="onViewConcept"
                />
              </v-window-item>

              <!-- Included Concepts Tab -->
              <v-window-item value="included">
                <IncludedConceptsTable
                  :items="store.includedItems"
                  :loading="store.includedLoading"
                  :error="store.includedError"
                  :manual-count="store.currentSet?.items?.length ?? 0"
                  :source-key="sourceKey"
                  @view-concept="onViewConcept"
                  @add-concepts="onAddFromResolved"
                  @retry="store.resolveIncluded(sourceKey)"
                />
              </v-window-item>

              <!-- Source Codes Tab -->
              <v-window-item value="source-codes">
                <IncludedSourceCodesTable
                  :active="activeTab === 'source-codes'"
                  :source-key="sourceKey"
                  @view-concept="onViewConcept"
                  @add-concepts="onAddFromResolved"
                />
              </v-window-item>

              <!-- Search Tab -->
              <v-window-item value="search">
                <ConceptSearchEmbed
                  @add-concept="onAddConcept"
                  @add-concepts="onAddConcepts"
                  @remove-concept="onRemoveConcept"
                  @view-concept="onViewConcept"
                />
              </v-window-item>

              <!-- Recommend Tab -->
              <v-window-item value="recommend">
                <RecommendTab
                  :active="activeTab === 'recommend'"
                  @concepts-added="onRecommendedConceptsAdded"
                />
              </v-window-item>

              <v-window-item value="compare">
                <CompareTab :active="activeTab === 'compare'" />
              </v-window-item>
            </v-window>
          </div>

          <!-- Concept detail replaces the tabs menu + body in normal flow
           (header stays visible) when a concept is opened from any table.
           The back arrow inside the detail clears it. -->
          <div
            v-if="viewingConcept"
            class="cs-editor__detail"
            data-testid="concept-set-editor-inline-detail"
          >
            <ConceptDetailContent
              :source-key="viewingConcept.sourceKey"
              :concept-id="viewingConcept.conceptId"
              :on-back="() => (viewingConcept = null)"
              @navigate="onInlineConceptNavigate"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Versions Dialog -->
    <AtlasDialog
      v-model="showVersionsDialog"
      :eyebrow="t('common.history').value"
      :title="t('cohortDefinitions.cohortDefinitionManager.tabs.versions').value"
      :close-label="t('common.close').value"
      max-width="1200"
      @close="showVersionsDialog = false"
    >
      <VersionsTabContent
        v-if="showVersionsDialog && props.conceptSet?.id"
        :config="versionsConfig"
      />
    </AtlasDialog>

    <AgentProvenanceDialog
      v-model="showAgentProvenanceDialog"
      kind="conceptset"
      :traces="agentProvenance.traces.value"
      :loading="agentProvenance.loading.value"
      :error="agentProvenance.error.value"
      @retry="agentProvenance.reload()"
    />
  </component>

  <!-- Tag selection dialog. -->
  <TagSelectionDialog
    v-model="showTagsDialog"
    :selected-tags="selectedTags"
    @update:selected-tags="onTagsChanged"
  />

  <EntityAccessDialog
    v-model="showAccessDialog"
    entity-type="CONCEPT_SET"
    :entity-id="conceptSetAccessId"
    :title="t('components.access.configureAccess').value"
    :subtitle="props.conceptSet?.name || undefined"
    @close="showAccessDialog = false"
  />

  <ConceptSetJsonDialog
    v-model="showExpressionJsonDialog"
    :json="expressionJson"
    :filename="expressionFilename"
    :can-apply="!isPreviewing"
    @apply="applyExpressionJson"
  />

  <!-- Confirmation dialogs — v-dialogs join the overlay stack, so they
       render above the side sheet regardless of where they're declared. -->
  <AtlasDialog
    v-model="showDiscardConfirm"
    :eyebrow="t('common.confirm').value"
    :title="t('common.unsavedChanges').value"
    max-width="440"
    @close="cancelDiscard"
  >
    {{
      t('common.unsavedChangesMessage').value
    }}
    <template #actions>
      <AtlasButton
        variant="ghost"
        @click="cancelDiscard"
      >
        {{ t('common.cancel').value }}
      </AtlasButton>
      <AtlasButton
        variant="danger"
        data-testid="cs-editor-discard-changes"
        @click="confirmDiscard"
      >
        {{ t('common.discard').value }}
      </AtlasButton>
    </template>
  </AtlasDialog>

  <AtlasDialog
    v-model="showSavePreviewConfirm"
    :eyebrow="t('common.confirm').value"
    :title="t('common.saveAsCurrentVersion').value"
    max-width="440"
    @close="showSavePreviewConfirm = false"
  >
    {{ t('common.savePreviewWarning').value }}
    <template #actions>
      <AtlasButton
        variant="ghost"
        @click="showSavePreviewConfirm = false"
      >
        {{ t('common.cancel').value }}
      </AtlasButton>
      <AtlasButton
        :loading="loading"
        :disabled="!canWrite || loading"
        @click="onSavePreviewAsCurrent"
      >
        {{ t('common.save').value }}
      </AtlasButton>
    </template>
  </AtlasDialog>

  <!-- Bulk paste IDs dialog. Resolves IDs against the vocabulary
       and shows a matched / unmatched summary before adding to the
       set. -->
  <AtlasDialog
    v-model="showPasteDialog"
    :eyebrow="t('cs.manager.pasteIds').value"
    :title="t('cs.manager.pasteIdsTitle').value"
    max-width="1200"
    @close="closePasteDialog"
  >
    <p class="cs-paste__hint">
      {{
        t('cs.manager.pasteIdsHint').value
      }}
    </p>
    <AtlasTextField
      v-model="pasteInput"
      :placeholder="'201826\n313217, 4329847\n443238'"
      :disabled="pasteResolving"
      :rows="6"
      multiline
      variant="outlined"
      hide-details
      class="cs-paste__textarea"
    />

    <div
      v-if="pasteResolved.length || pasteUnresolved.length"
      class="cs-paste__summary"
    >
      <div
        v-if="pasteResolved.length"
        class="cs-paste__summary-row cs-paste__summary-row--ok"
      >
        <AtlasIcon
          icon="mdi-check-circle-outline"
          size="18"
        />
        <span>{{ t('cs.manager.pasteIdsResolved').value }}:
          {{ pasteResolved.length }}</span>
      </div>
      <div
        v-if="pasteUnresolved.length"
        class="cs-paste__summary-row cs-paste__summary-row--err"
      >
        <AtlasIcon
          icon="mdi-alert-circle-outline"
          size="18"
        />
        <span>{{ t('cs.manager.pasteIdsUnresolved').value }}:
          {{ pasteUnresolved.join(', ') }}</span>
      </div>
    </div>

    <ConceptTable
      v-if="pasteResolved.length"
      :concepts="pasteResolved"
      :loading="pasteResolving"
      :total-items="pasteResolved.length"
      :items-per-page="25"
      :visible-column-keys="conceptTablePreferencesStore.visibleColumnKeys"
      :source-key="sourceKey"
      :linkable="false"
      class="mt-4"
      data-testid="paste-ids-resolved-table"
    />

    <template #actions>
      <ConceptAddOptions
        v-model="pasteAddFlags"
        :selected-count="pasteResolved.length"
        :disabled="pasteResolving"
        data-testid="paste-ids-add-options"
        @add="applyPastedConcepts"
      />
      <AtlasButton
        v-if="!pasteResolved.length && !pasteUnresolved.length"
        :loading="pasteResolving"
        :disabled="!pasteInput.trim()"
        @click="resolvePastedIds"
      >
        {{ t('cs.manager.pasteIdsResolveBtn').value }}
      </AtlasButton>
      <AtlasButton
        variant="ghost"
        :disabled="pasteResolving"
        @click="closePasteDialog"
      >
        {{ t('common.cancel').value }}
      </AtlasButton>
    </template>
  </AtlasDialog>

  <!-- Import by source code dialog. Resolves source codes (alphanumeric, e.g.
       ICD10 codes) against the vocabulary and shows a matched / unmatched
       summary before adding to the set. -->
  <AtlasDialog
    v-model="showSourceCodeDialog"
    :eyebrow="t('cs.manager.importSourceCodes').value"
    :title="t('cs.manager.importSourceCodesTitle').value"
    max-width="1200"
    @close="closeSourceCodeDialog"
  >
    <p class="cs-paste__hint">
      {{
        t('cs.manager.importSourceCodesHint').value
      }}
    </p>
    <AtlasTextField
      v-model="sourceCodeInput"
      :placeholder="'E11.9\n250.00, 44054006'"
      :disabled="sourceCodeResolving"
      :rows="6"
      multiline
      variant="outlined"
      hide-details
      class="cs-paste__textarea"
    />

    <div
      v-if="sourceCodeResolved.length || sourceCodeUnresolved.length"
      class="cs-paste__summary"
    >
      <div
        v-if="sourceCodeResolved.length"
        class="cs-paste__summary-row cs-paste__summary-row--ok"
      >
        <AtlasIcon
          icon="mdi-check-circle-outline"
          size="18"
        />
        <span>{{ t('cs.manager.pasteIdsResolved').value }}:
          {{ sourceCodeResolved.length }}</span>
      </div>
      <div
        v-if="sourceCodeUnresolved.length"
        class="cs-paste__summary-row cs-paste__summary-row--err"
      >
        <AtlasIcon
          icon="mdi-alert-circle-outline"
          size="18"
        />
        <span>{{ t('cs.manager.pasteIdsUnresolved').value }}:
          {{ sourceCodeUnresolved.join(', ') }}</span>
      </div>
    </div>

    <template v-if="sourceCodeResolved.length">
      <ConceptFacetFilters
        :facet-options="sourceCodeFacetOptions"
        :selected="sourceCodeFacetSelection"
        :active-filter-count="sourceCodeActiveFilterCount"
        :result-filter="sourceCodeTextFilter"
        :facets="sourceCodeFilterFacets"
        class="mt-4"
        @update:facet="({ key, values }) => setSourceCodeFacet(key, values)"
        @update:result-filter="setSourceCodeTextFilter"
        @clear="clearSourceCodeFilters"
      />

      <ConceptTable
        v-model:selected="sourceCodeSelectedIds"
        :concepts="filteredSourceCodeConcepts"
        :loading="sourceCodeResolving"
        :total-items="filteredSourceCodeConcepts.length"
        :items-per-page="25"
        :visible-column-keys="conceptTablePreferencesStore.visibleColumnKeys"
        selectable
        class="mt-4"
      />

      <SourceCodeStandardMappings
        v-model:target="sourceCodeImportTarget"
        :sources="filteredSourceCodeConcepts"
        :standards-by-source="sourceCodeStandardsBySource"
        :loading="sourceCodeMappingsLoading"
        :failed="sourceCodeMappingsFailed"
      />
    </template>

    <template #actions>
      <ConceptAddOptions
        v-if="sourceCodeResolved.length"
        v-model="sourceCodeAddFlags"
        :selected-count="sourceCodeConceptsToAdd.length"
        :disabled="sourceCodeResolving"
        data-testid="source-code-add-options"
        @add="applySourceCodeConcepts"
      />
      <AtlasButton
        v-if="!sourceCodeResolved.length && !sourceCodeUnresolved.length"
        :loading="sourceCodeResolving"
        :disabled="!sourceCodeInput.trim()"
        @click="resolvePastedSourceCodes"
      >
        {{ t('cs.manager.pasteIdsResolveBtn').value }}
      </AtlasButton>
      <AtlasButton
        variant="ghost"
        :disabled="sourceCodeResolving"
        @click="closeSourceCodeDialog"
      >
        {{ t('common.cancel').value }}
      </AtlasButton>
    </template>
  </AtlasDialog>

  <!-- Import by JSON dialog. Accepts a pasted concept set expression
       ({ items: [...] }) and adds the resolved items to the set. -->
  <AtlasDialog
    v-model="showJsonDialog"
    :eyebrow="t('cs.manager.importJson').value"
    :title="t('cs.manager.importJsonTitle').value"
    max-width="1200"
    @close="closeJsonDialog"
  >
    <p class="cs-paste__hint">
      {{
        t('cs.manager.importJsonHint').value
      }}
    </p>
    <AtlasTextField
      v-model="jsonInput"
      :placeholder="'{ &quot;items&quot;: [ { &quot;concept&quot;: { &quot;CONCEPT_ID&quot;: 201826, ... }, &quot;isExcluded&quot;: false, &quot;includeDescendants&quot;: true, &quot;includeMapped&quot;: false } ] }'"
      :rows="8"
      multiline
      variant="outlined"
      hide-details
      class="cs-paste__textarea"
    />

    <div
      v-if="jsonParsed && jsonItems.length"
      class="cs-paste__summary"
    >
      <div class="cs-paste__summary-row cs-paste__summary-row--ok">
        <AtlasIcon
          icon="mdi-check-circle-outline"
          size="18"
        />
        <span>{{ t('cs.manager.pasteIdsResolved').value }}:
          {{ jsonItems.length }}</span>
      </div>
    </div>
    <ConceptSetTable
      v-if="jsonParsed && jsonItems.length"
      :items="jsonItems"
      :source-key="sourceKey"
      readonly
      class="mt-4"
      data-testid="json-import-items-table"
    />
    <div
      v-if="jsonError"
      class="cs-paste__summary"
    >
      <div class="cs-paste__summary-row cs-paste__summary-row--err">
        <AtlasIcon
          icon="mdi-alert-circle-outline"
          size="18"
        />
        <span>{{ jsonError }}</span>
      </div>
    </div>

    <template #actions>
      <AtlasButton
        variant="ghost"
        @click="closeJsonDialog"
      >
        {{ t('common.cancel').value }}
      </AtlasButton>
      <AtlasButton
        v-if="!jsonParsed || !jsonItems.length"
        :disabled="!jsonInput.trim()"
        @click="parseJsonImport"
      >
        {{ t('cs.manager.importJsonParseBtn').value }}
      </AtlasButton>
      <AtlasButton
        v-else
        variant="secondary"
        data-testid="cs-editor-json-append"
        @click="applyJsonItems('append')"
      >
        {{ t('cs.manager.importFromRepositoryAppend').value }}
      </AtlasButton>
      <AtlasButton
        v-if="jsonParsed && jsonItems.length"
        variant="danger"
        data-testid="cs-editor-json-overwrite"
        @click="applyJsonItems('overwrite')"
      >
        {{ t('cs.manager.importFromRepositoryOverwrite').value }}
      </AtlasButton>
    </template>
  </AtlasDialog>

  <ConceptSetSelectionDialog
    v-if="embedded && showRepositoryPicker"
    v-model="showRepositoryPicker"
    repository-only
    @concept-set-selected="onRepositoryConceptSetSelected"
  />

  <!-- Repository import confirmation: the user chooses append or overwrite. -->
  <AtlasDialog
    v-model="showRepositoryImportConfirm"
    :eyebrow="t('cs.manager.importFromRepository').value"
    :title="t('cs.manager.importFromRepositoryConfirmTitle').value"
    max-width="520"
    data-testid="cs-editor-repository-import-confirm"
    @close="cancelRepositoryImport"
  >
    <p v-if="pendingRepositoryImport">
      {{
        tv('cs.manager.importFromRepositoryConfirmMessage', {
          source: pendingRepositoryImport.name,
          sourceCount: pendingRepositoryImport.items.length,
          target: form.name || drawerRailLabel,
          targetCount: store.currentSet?.items.length ?? 0,
        })
      }}
    </p>
    <template #actions>
      <AtlasButton
        variant="ghost"
        data-testid="cs-editor-repository-import-cancel"
        @click="cancelRepositoryImport"
      >
        {{ t('common.cancel').value }}
      </AtlasButton>
      <AtlasButton
        variant="secondary"
        data-testid="cs-editor-repository-import-append"
        @click="applyRepositoryImport('append')"
      >
        {{ t('cs.manager.importFromRepositoryAppend').value }}
      </AtlasButton>
      <AtlasButton
        variant="danger"
        data-testid="cs-editor-repository-import-overwrite"
        @click="applyRepositoryImport('overwrite')"
      >
        {{ t('cs.manager.importFromRepositoryOverwrite').value }}
      </AtlasButton>
    </template>
  </AtlasDialog>

  <ConceptSetOptimizeDialog
    v-if="showOptimizeDialog"
    v-model="showOptimizeDialog"
    :items="store.currentSet?.items ?? []"
    :source-key="sourceKey"
    :concept-set-name="form.name"
    :can-create-new="!embedded && hasPermission('create:conceptset')"
    :busy="optimizeSaving"
    @overwrite="onOptimizeOverwrite"
    @create="onOptimizeCreate"
  />
</template>

<script setup lang="ts">
import { logger } from '@/utils/logger'
import { assignedTags } from '@/utils/asset-tags'
import TagSelectionDialog from '@/components/tags/TagSelectionDialog.vue'
import AssetAuthorship from '@/components/shared/AssetAuthorship.vue'
import { ref, computed, getCurrentScope, inject, watch, toRef } from 'vue'
import { useI18n } from '@/composables/useI18n'
import { useUnsavedChangesGuard } from '@/composables/useUnsavedChangesGuard'
import { useConceptSetsStore } from '@/stores/concept-sets'
import { useConceptTablePreferencesStore } from '@/stores/concept-table-preferences'
import { useNotifications } from '@/stores/notifications'
import { usePermissions } from '@/composables/usePermissions'
import { useEntityAccess } from '@/composables/useEntityAccess'
import DisabledReasonTooltip from '@/components/shared/DisabledReasonTooltip.vue'
import UnsavedChangesIndicator from '@/components/shared/UnsavedChangesIndicator.vue'
import { resolveSaveDisabledReason } from '@/utils/save-disabled-reason'
import { isConceptMissing, type ConceptSet, type ConceptSetListItem, type Concept, type ConceptSetItem, type ConceptAddFlags } from '@/models/concept-set.types'
import type { VersionsConfig, VersionsTableItem, User } from '@/components/versions/types'
import { entityAuthor } from '@/utils/user-display'
import { EntityAccessDialog, EntityAccessLockButton } from '@/components/access'
import type { Tag } from '@/models/cohort.types'
import ConceptSearchEmbed from './ConceptSearchEmbed.vue'
import ConceptFacetFilters from './ConceptFacetFilters.vue'
import ConceptSetTable from './ConceptSetTable.vue'
import ConceptTable from './ConceptTable.vue'
import IncludedConceptsTable from './IncludedConceptsTable.vue'
import IncludedSourceCodesTable from './IncludedSourceCodesTable.vue'
import RecommendTab from './RecommendTab.vue'
import CompareTab from './CompareTab.vue'
import ConceptSetOptimizeDialog from './ConceptSetOptimizeDialog.vue'
import ConceptDetailContent from './detail/ConceptDetailContent.vue'
import ConceptAddOptions from './ConceptAddOptions.vue'
import SourceCodeStandardMappings from './SourceCodeStandardMappings.vue'
import { AtlasForm, AtlasInlineField, AtlasAlert, AtlasButton, AtlasBadge, AtlasChip, AtlasDialog, AtlasIcon, AtlasIconButton, AtlasList, AtlasListItem, AtlasMenu, AtlasSideSheet, AtlasTab, AtlasTabs, AtlasTextField, AtlasTooltip } from '@/components/ui'
import VersionsTabContent from '@/components/versions/VersionsTabContent.vue'
import AgentProvenanceDialog from '@/components/provenance/AgentProvenanceDialog.vue'
import { useAgentProvenance } from '@/composables/useAgentProvenance'
import { getVersions as getConceptSetVersions } from '@/services/concept-set-versions.service'
import { getConceptsByIds, getConceptsBySourceCodes, getStandardConceptMappings } from '@/services/concept-search.service'
import { useWebAPIStore } from '@/stores/webapi'
import { conceptVocabularyKey } from '@/utils/concept-vocabulary'
import {
  parsePastedIds,
  parsePastedSourceCodes,
  indexStandardConceptsBySource,
  conceptsForImportTarget,
  type SourceCodeImportTarget,
  parseConceptSetJson,
} from './concept-set-import'
import { conceptSetItemToExpressionItem } from '@/utils/api-mappers'
import { useConceptFacets, type FacetDefinition } from '@/composables/useConceptFacets'
import ConceptSetJsonDialog from './ConceptSetJsonDialog.vue'
import ConceptSetSelectionDialog from '@/components/cohort/ConceptSetSelectionDialog.vue'
import { getConceptSetById } from '@/services/concept-set.service'

const { t, tv } = useI18n()
const conceptTablePreferencesStore = useConceptTablePreferencesStore()
const webapiStore = useWebAPIStore()

// ============================================================================
// Props & Emits
// ============================================================================

interface Props {
  modelValue: boolean
  conceptSet: ConceptSet | null
  embedded?: boolean
  presentation?: 'drawer' | 'page'
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [conceptSet: ConceptSet]
  apply: [conceptSet: ConceptSet]
  'created-copy': [conceptSet: ConceptSet]
  delete: [id: number | string]
  'back-to-current': []
}>()

// ============================================================================
// Store
// ============================================================================

const store = useConceptSetsStore()
const isPagePresentation = computed(() => props.presentation === 'page')
const isPreviewing = computed(() => !!store.previewVersion)
const drawerProps = computed(() =>
  isPagePresentation.value
    ? {}
    : {
        modelValue: props.modelValue,
        ariaLabel: drawerRailLabel.value,
        'data-testid': 'concept-set-editor-sheet',
      }
)

// Ownership drives what the current user may do with a set, so the editor says
// who owns it rather than leaving that to be inferred (#269).
const authorship = computed(() => {
  const set = store.currentSet
  if (!set?.id || set.id === 'new') return null
  return {
    createdBy: set.createdBy,
    createdDate: set.createdDate,
    modifiedBy: set.modifiedBy,
    modifiedDate: set.modifiedDate,
  }
})
const notify = useNotifications()

// ============================================================================
// Local State
// ============================================================================

const formValid = ref(false)
const loading = ref(false)
const hasUnsavedChanges = ref(false)
// Save and Create are offered only once there is something to save. Apply in
// an embedded editor hands the set back to its parent, which saves it, so it
// stays available.
const hasChangesToSave = computed(() => props.embedded || hasUnsavedChanges.value)
const showUnsavedIndicator = computed(
  () => !props.embedded && !isPreviewing.value && hasUnsavedChanges.value
)
const editorScope = getCurrentScope()
const editorClosed = () => editorScope?.active === false
let editRevision = 0

function markEdited() {
  editRevision++
  hasUnsavedChanges.value = true
}

const activeTab = ref<string>('selected') // Tab state for concept building - default to selected

// Inline concept detail view state. When set, the editor body swaps from the
// tabs to a ConceptDetailContent panel with a back button. Cleared on back
// or when the editor closes.
const viewingConcept = ref<{ sourceKey: string; conceptId: number } | null>(null)

function onViewConcept(payload: { conceptId: number; sourceKey: string }) {
  viewingConcept.value = { sourceKey: payload.sourceKey, conceptId: payload.conceptId }
}

function onInlineConceptNavigate(conceptId: number) {
  if (!viewingConcept.value) return
  onViewConcept({ sourceKey: viewingConcept.value.sourceKey, conceptId })
}

// Reset the inline detail view when the editor closes so reopening starts on
// the tabs again, not on a stale concept page.
watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      viewingConcept.value = null
      store.resetIncluded()
    } else {
      // New concept sets open on the Search tab so the user can start adding
      // concepts immediately; existing sets, and new ones already seeded with
      // concepts (created from search terms), open on the Selected
      // (expression) tab. See OHDSI/Atlas3 discussion #97. Read props directly
      // rather than the `isEditMode` computed, which is declared later (this
      // immediate watcher runs during setup, before that binding exists).
      const isExisting = props.conceptSet?.id !== undefined && props.conceptSet?.id !== null
      const hasItems = (props.conceptSet?.items?.length ?? 0) > 0
      activeTab.value = isExisting || hasItems ? 'selected' : 'search'
    }
  },
  { immediate: true },
)

interface FormData {
  name: string
}

const form = ref<FormData>({
  name: '',
})

// Version management state
const showVersionsDialog = ref(false)
const versionCount = ref(0)
const versionHistoryLabel = computed(() => {
  if (versionCount.value === 0) return t('cs.manager.versionHistoryNone').value
  if (versionCount.value === 1) return t('cs.manager.versionHistoryOne').value
  return t('cs.manager.versionHistoryMany', { count: versionCount.value }).value
})

// AI-agent history (MCP provenance). An embedded editor's id is a cohort-local
// CodesetId, not a repository concept set, so it has none.
const agentProvenanceId = computed(() => {
  const id = props.conceptSet?.id
  return !props.embedded && typeof id === 'number' ? id : null
})
const agentProvenance = useAgentProvenance('conceptset', agentProvenanceId)
const showAgentProvenanceDialog = ref(false)

// Reloaded on open: an agent may have changed the concept set since the page loaded.
function openAgentProvenanceDialog() {
  showAgentProvenanceDialog.value = true
  void agentProvenance.reload()
}

// Confirmation dialog state — replaces native window.confirm calls
// so close + delete confirmations match the rest of the app.
const showCloseConfirm = ref(false)

// Only the full-page editor owns the route. As a drawer inside another editor
// (cohort, incidence rate, characterization), that editor guards the leave.
const leaveGuard = useUnsavedChangesGuard(
  () => isPagePresentation.value && hasUnsavedChanges.value,
  { onDiscard: () => store.closeEditor() }
)
const showDiscardConfirm = computed({
  get: () => showCloseConfirm.value || leaveGuard.showDialog.value,
  set: (value: boolean) => {
    if (!value) cancelDiscard()
  },
})
const showSavePreviewConfirm = ref(false)

// Tag selection dialog state.
const showTagsDialog = ref(false)
const showAccessDialog = ref(false)
const selectedTags = ref<Tag[]>([])
function onTagsChanged(tags: Tag[]) {
  selectedTags.value = tags
  markEdited()
}

const loadedTags = ref<Tag[]>([])
// Bulk paste (IDs) dialog state.
const showPasteDialog = ref(false)
const pasteInput = ref('')
const pasteResolving = ref(false)
const pasteResolved = ref<Concept[]>([])
const pasteUnresolved = ref<number[]>([])
const pasteAddFlags = ref<Required<ConceptAddFlags>>({
  isExcluded: false,
  includeDescendants: false,
  includeMapped: false,
})

// Import by source code dialog state.
const showSourceCodeDialog = ref(false)
const sourceCodeInput = ref('')
const sourceCodeResolving = ref(false)
const sourceCodeResolved = ref<Concept[]>([])
const sourceCodeUnresolved = ref<string[]>([])
const sourceCodeSelectedIds = ref<number[]>([])
const sourceCodeAddFlags = ref<Required<ConceptAddFlags>>({
  isExcluded: false,
  includeDescendants: false,
  includeMapped: false,
})
const sourceCodeFilterFacets: FacetDefinition[] = [
  { key: 'vocabularyId', label: 'Vocabulary', display: concept => concept.vocabularyId || '' },
  { key: 'domainId', label: 'Domain', display: concept => concept.domainId || '' },
]
const {
  selected: sourceCodeFacetSelection,
  textFilter: sourceCodeTextFilter,
  facetOptions: sourceCodeFacetOptions,
  filteredConcepts: filteredSourceCodeConcepts,
  activeFilterCount: sourceCodeActiveFilterCount,
  setFacet: setSourceCodeFacet,
  setTextFilter: setSourceCodeTextFilter,
  clearFilters: clearSourceCodeFilters,
} = useConceptFacets(sourceCodeResolved, sourceCodeFilterFacets)
const sourceCodeStandardsBySource = ref<Map<number, Concept[]>>(new Map())
const sourceCodeMappingsLoading = ref(false)
const sourceCodeMappingsFailed = ref(false)
const sourceCodeImportTarget = ref<SourceCodeImportTarget>('source')
let sourceCodeMappingsRequest = 0
const sourceCodeConceptsToAdd = computed(() => {
  const selectedIds = new Set(sourceCodeSelectedIds.value)
  return conceptsForImportTarget(
    sourceCodeResolved.value.filter(concept => selectedIds.has(concept.conceptId)),
    sourceCodeStandardsBySource.value,
    sourceCodeImportTarget.value
  )
})

// Import by JSON dialog state.
const showJsonDialog = ref(false)
const showExpressionJsonDialog = ref(false)
const jsonInput = ref('')
const jsonItems = ref<ConceptSetItem[]>([])
const jsonError = ref('')
const jsonParsed = ref(false)
const expressionJson = computed(() =>
  JSON.stringify(
    { items: (store.currentSet?.items ?? []).map(conceptSetItemToExpressionItem) },
    null,
    2
  )
)
const expressionFilename = computed(() => {
  const name = form.value.name.trim() || 'concept-set'
  return `${name.replace(/[<>:"/\\|?*]+/g, '-')}.json`
})

// Source key for vocabulary lookups.
//
// When the editor is opened from ConceptsView, the page provides an injected
// 'sourceKey' which we honour as the highest-priority source. When opened from
// elsewhere (e.g. the cohort builder), nothing is provided, so we resolve the
// same way ConceptTable does: WebAPI store's valid vocabulary source, then the
// configured default. The previous hardcoded 'SYNPUF1K' default 404'd whenever
// that wasn't the configured source, breaking the Selected / Included tabs and
// the Paste IDs flow (#94 / #95).
const injectedSourceKey = inject<{ value: string }>('sourceKey', { value: '' })

const sourceKey = computed<string>(
  () => injectedSourceKey.value || conceptVocabularyKey(webapiStore),
)

const showOptimizeDialog = ref(false)
const optimizeSaving = ref(false)

// Import from repository (embedded editors only).
const showRepositoryPicker = ref(false)
const showRepositoryImportConfirm = ref(false)
const pendingRepositoryImport = ref<{ name: string; items: ConceptSetItem[] } | null>(null)

const optimizeDisabledReason = computed<string>(() => {
  if ((store.currentSet?.items.length ?? 0) < 2) {
    return tv('cs.manager.optimizeNeedsTwoItems')
  }
  // The optimizer resolves against the vocabulary, so a concept the vocabulary
  // lacks would silently drop out of the optimized set.
  if (missingConceptIds.value.length > 0) {
    return tv('cs.manager.optimizeMissingConcepts')
  }
  return ''
})

const optimizeDisabled = computed(
  () => !!optimizeDisabledReason.value || !!store.previewVersion || loading.value
)

const missingConceptIds = computed(() =>
  (store.currentSet?.items ?? []).filter(isConceptMissing).map(item => item.conceptId)
)

// ============================================================================
// Computed
// ============================================================================

const isEditMode = computed(() => {
  return props.conceptSet?.id !== undefined && props.conceptSet?.id !== null
})

// Permission gating: a new concept set needs `create:conceptset`; editing
// or deleting an existing one needs write access on the specific entity.
const conceptSetId = computed<number | string | null>(() => props.conceptSet?.id ?? null)
const conceptSetAccessId = computed<number | null>(() =>
  typeof props.conceptSet?.id === 'number' ? props.conceptSet.id : null
)
const { hasPermission } = usePermissions()
const { canWrite } = useEntityAccess('conceptSet', conceptSetId)
const canSubmit = computed<boolean>(() => {
  if (isPreviewing.value) return false
  // Embedded sets carry cohort-local codeset ids; entity access on that id
  // would check an unrelated repository concept set. The cohort's own save
  // flow gates persistence instead.
  if (props.embedded) return true
  return isEditMode.value ? canWrite.value : hasPermission('create:conceptset')
})

const saveDisabledReason = computed<string>(() =>
  resolveSaveDisabledReason({
    entity: tv('const.entityName.conceptSet'),
    isNew: !isEditMode.value,
    // nameError already says what is wrong with the name, so it is surfaced
    // verbatim rather than replaced with the generic "give it a name".
    hasName: !nameError.value,
    hasPermission: canSubmit.value,
    isSaving: loading.value,
    translate: tv,
  })
)

const itemCount = computed(() => {
  return store.currentSet?.items?.length || 0
})

const eyebrowText = computed(() => {
  if (isEditMode.value && props.conceptSet?.id !== undefined) {
    return `${t('common.conceptSet').value} · #${props.conceptSet.id}`
  }
  return t('common.conceptSet').value
})

const drawerRailLabel = computed(() => t('cs.manager.editorRailLabel').value)

// Lightweight name validation surfaced under the inline title input
// (replaces the v-text-field error-messages slot — the inline title
// can't host the v-form rules system).
const nameError = computed(() => {
  const v = form.value.name
  if (!v || v.trim().length === 0) {
    return t('commonErrors.nameRequired').value
  }
  if (v.length > 255) {
    return t('commonErrors.lengthValidation').value
  }
  return ''
})

// Drive the v-form's validity off our single field's error so the
// Save button stays disabled while the name is invalid.
watch(
  nameError,
  err => {
    formValid.value = !err
  },
  { immediate: true }
)

// Versions configuration
const versionsConfig = computed<VersionsConfig>(() => {
  const conceptSetId = props.conceptSet?.id
  const assetId = typeof conceptSetId === 'number' ? conceptSetId : 0

  return {
    assetType: 'conceptset',
    assetId,
    currentVersion: () => getCurrentVersionRow(),
    previewVersion: toRef(store, 'previewVersion'),
    canEdit: computed(() => !store.previewVersion),
    isDirty: toRef(() => hasUnsavedChanges.value),
    clearPreview: () => store.clearPreviewVersion(),
  }
})

// Get current version row for versions table
function getCurrentVersionRow(): VersionsTableItem {
  const conceptSet =
    store.previewVersion && store.latestSavedSet ? store.latestSavedSet : props.conceptSet
  if (!conceptSet) {
    return {
      version: 0,
      assetId: 0,
      createdBy: { id: 0, name: 'Unknown' },
      createdDate: new Date().toISOString(),
      comment: null,
      archived: false,
      displayVersion: 'Current',
      isCurrent: true,
      isPreviewing: false,
      formattedDate: 'Current',
    }
  }

  const createdBy: User = entityAuthor(conceptSet)

  // Handle createdDate/modifiedDate which can be string or number
  const dateValue = conceptSet.modifiedDate || conceptSet.createdDate
  const createdDate =
    typeof dateValue === 'number'
      ? new Date(dateValue).toISOString()
      : dateValue || new Date().toISOString()

  return {
    version: 0,
    assetId: typeof conceptSet.id === 'number' ? conceptSet.id : 0,
    createdBy,
    createdDate,
    comment: null,
    archived: false,
    displayVersion: 'Current',
    isCurrent: true,
    isPreviewing: false,
    formattedDate: 'Current',
  }
}

// ============================================================================
// Validation Rules
// ============================================================================

// Validation now lives in the nameError computed above so the inline
// title input can surface its own error message without depending on
// v-text-field's rules slot.

// ============================================================================
// Watchers
// ============================================================================

// Load concept set data when editor opens
watch(
  () => props.conceptSet,
  newSet => {
    if (newSet) {
      form.value = {
        name: newSet.name || '',
      }
      // A name entered in the creation dialog is already an unsaved edit.
      hasUnsavedChanges.value = isPagePresentation.value && !isEditMode.value && !!form.value.name.trim()
    } else {
      // Reset form for new concept set
      form.value = {
        name: '',
      }
      hasUnsavedChanges.value = false
    }
  },
  { immediate: true }
)

// Seed tag state from the incoming concept set so the dialog opens
// pre-populated, and loadedTags tracks what was last saved.
watch(
  () => props.conceptSet,
  cs => {
    selectedTags.value = assignedTags(cs?.tags)
    loadedTags.value = assignedTags(cs?.tags)
  },
  { immediate: true }
)

// Unsaved-changes is driven by explicit user actions only — the
// previous deep watcher on `form` fired on the initial assignment
// when the editor opened, which marked a freshly-opened set as
// dirty before the user had touched anything.

async function loadVersionCount(id: ConceptSet['id']): Promise<void> {
  // An embedded id is a cohort-local CodesetId — querying /conceptset/{id}/version
  // with it would fetch an unrelated repository set's history.
  if (props.embedded || !id || typeof id !== 'number') {
    versionCount.value = 0
    return
  }
  try {
    const versions = await getConceptSetVersions(id)
    if (props.conceptSet?.id === id) versionCount.value = versions.length
  } catch (err) {
    if (props.conceptSet?.id !== id) return
    logger.error('ConceptSetEditor', 'Failed to load version count', err)
    versionCount.value = 0
  }
}

// Load version count when concept set changes
watch(() => props.conceptSet?.id, loadVersionCount, { immediate: true })

// ============================================================================
// Methods
// ============================================================================

async function onSave() {
  if (loading.value || !formValid.value || !canSubmit.value) return
  const submittedRevision = editRevision
  const original = store.currentSet

  loading.value = true

  try {
    let result

    // Snapshot before the save: persisting mutates the store's concept set, which
    // re-runs the props.conceptSet watcher and resets both refs to the still
    // tag-less persisted value. Reading them after the await would diff nothing,
    // so a newly added tag would never be assigned.
    const tagsBeforeSave = [...loadedTags.value]
    const tagsToPersist = [...selectedTags.value]

    const updating = isEditMode.value && !!props.conceptSet?.id
    if (updating) {
      result = await store.update({
        ...props.conceptSet,
        name: form.value.name,
        items: store.currentSet?.items || [],
      })
    } else {
      result = await store.create({
        name: form.value.name,
        items: store.currentSet?.items || [],
      })
    }

    if (editorClosed() || (!result && original !== store.currentSet)) return
    if (result) {
      const savedId = result?.id
      if (updating) void loadVersionCount(savedId)
      if (savedId !== undefined && savedId !== null) {
        const savedEditor = store.currentSet
        const tagResult = await store.syncTags(savedId, tagsBeforeSave, tagsToPersist)
        if (editorClosed() || savedEditor !== store.currentSet) return
        selectedTags.value = [...tagsToPersist]
        if (!tagResult.success) {
          // Some assignments may have succeeded. Retry against the confirmed
          // subset while keeping the user's requested tags in the editor.
          loadedTags.value = assignedTags(store.currentSet?.tags)
          hasUnsavedChanges.value = true
          notify.danger(tv('conceptSets.tagUpdateFailed'), {
            message: tagResult.error,
          })
          return
        }
        loadedTags.value = [...tagsToPersist]
      }
      // The parent reloads or closes on save. Keep newer edits in place
      // even if the persisted-set watcher reset the dirty flag meanwhile.
      if (editRevision !== submittedRevision) {
        hasUnsavedChanges.value = true
        return
      }
      hasUnsavedChanges.value = false
      notify.success(tv(updating ? 'conceptSets.updated' : 'conceptSets.created'))
      emit('save', result)
      if (!isPagePresentation.value) {
        emit('update:modelValue', false)
      }
    } else {
      const partiallyCreated = !updating && original?.id != null
      if (partiallyCreated) hasUnsavedChanges.value = true
      notify.danger(
        tv(updating || partiallyCreated ? 'conceptSets.updateFailed' : 'conceptSets.createFailed'),
        { message: store.error ?? undefined }
      )
    }
  } finally {
    loading.value = false
  }
}

function requestSavePreviewAsCurrent() {
  if (!canWrite.value) return
  showSavePreviewConfirm.value = true
}

async function onSavePreviewAsCurrent() {
  if (loading.value || !canWrite.value || !isPreviewing.value) return
  loading.value = true
  try {
    const saved = await store.savePreviewAsCurrent()
    if (saved && store.currentSet) {
      showSavePreviewConfirm.value = false
      emit('save', store.currentSet)
    }
  } finally {
    loading.value = false
  }
}

function onApply() {
  if (!formValid.value) return

  emit('apply', {
    id: props.conceptSet?.id,
    name: form.value.name,
    items: store.currentSet?.items ?? [],
  } as ConceptSet)
  hasUnsavedChanges.value = false
  emit('update:modelValue', false)
}

function onTitleInput(event: Event) {
  const target = event.target as HTMLInputElement
  form.value.name = target.value
  markEdited()
}

function onClose() {
  if (hasUnsavedChanges.value) {
    showCloseConfirm.value = true
    return
  }

  hasUnsavedChanges.value = false
  emit('update:modelValue', false)
}

function onDrawerModelValueChange(value: boolean) {
  if (value) {
    emit('update:modelValue', true)
    return
  }

  onClose()
}

function cancelDiscard() {
  showCloseConfirm.value = false
  leaveGuard.cancelLeave()
}

function confirmDiscard() {
  if (leaveGuard.showDialog.value) {
    void leaveGuard.confirmLeave()
    return
  }
  confirmClose()
}

function confirmClose() {
  showCloseConfirm.value = false
  hasUnsavedChanges.value = false
  emit('update:modelValue', false)
}

// ============================================================================
// Concept Building Methods
// ============================================================================

// A brand-new set opens on Search so users can add concepts right away, but a
// single add left the search view up with no visible confirmation that
// anything happened, since the added concept only shows on the Selected tab.
// Switch there after the FIRST concept lands in an empty set, not on every
// add, so search-then-add-several still works (#210).
function showResultAfterFirstAdd(wasEmpty: boolean) {
  if (wasEmpty && (store.currentSet?.items.length ?? 0) > 0) {
    activeTab.value = 'selected'
  }
}

function onAddConcept(concept: Concept, flags?: ConceptAddFlags) {
  if (isPreviewing.value) return
  const wasEmpty = (store.currentSet?.items.length ?? 0) === 0
  store.addConceptToSet(concept, flags)
  markEdited()
  showResultAfterFirstAdd(wasEmpty)
}

function onAddConcepts(concepts: Concept[], flags?: ConceptAddFlags) {
  if (isPreviewing.value) return
  const wasEmpty = (store.currentSet?.items.length ?? 0) === 0
  for (const concept of concepts) {
    store.addConceptToSet(concept, flags)
  }
  markEdited()
  showResultAfterFirstAdd(wasEmpty)
}

/**
 * Adding from the Included Concepts or Source Codes tabs, where the rows are
 * the resolved expansion of the expression rather than its items. The new items
 * change what resolves, so the lists have to be recomputed or the row the user
 * just excluded stays on screen and nothing appears to have happened (#224).
 */
function onAddFromResolved(concepts: Concept[], flags?: ConceptAddFlags) {
  onAddConcepts(concepts, flags)
  void store.resolveIncluded(sourceKey.value)
  if (activeTab.value === 'source-codes') {
    void store.resolveSourceCodes(sourceKey.value)
  }
}

function onRemoveConcept(concept: Concept) {
  if (isPreviewing.value) return
  store.removeConceptFromSet(concept.conceptId)
  markEdited()
}

// These address one row rather than a concept id: the same concept can hold
// several rows with different flags, and removing or toggling by id would take
// its siblings with it (#226).
function onRemoveFromSet(item: ConceptSetItem) {
  if (isPreviewing.value) return
  store.removeConceptItem(item)
  markEdited()
}

function onToggleDescendants(item: ConceptSetItem) {
  if (isPreviewing.value) return
  store.toggleConceptItemFlag(item, 'includeDescendants')
  markEdited()
}

function onToggleMapped(item: ConceptSetItem) {
  if (isPreviewing.value) return
  store.toggleConceptItemFlag(item, 'includeMapped')
  markEdited()
}

function onToggleExclude(item: ConceptSetItem) {
  if (isPreviewing.value) return
  store.toggleConceptItemFlag(item, 'isExcluded')
  markEdited()
}

function onRecommendedConceptsAdded(count: number) {
  markEdited()
  // Same rule as onAddConcept: only jump to Selected when this batch is
  // what populated a previously-empty set, not on every recommend-add (#210).
  if (count > 0 && store.currentSet?.items.length === count) {
    activeTab.value = 'selected'
  }
}

function downloadExpressionJson() {
  const blob = new Blob([expressionJson.value], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = expressionFilename.value
  link.click()
  URL.revokeObjectURL(url)
}

async function copyExpressionJson() {
  try {
    await navigator.clipboard.writeText(expressionJson.value)
    notify.success(t('components.cohortBuilder.jsonCopied').value)
  } catch (error) {
    logger.error('ConceptSetEditor', 'Clipboard copy failed', error)
    notify.danger(t('commonErrors.copyFailed').value)
  }
}

function applyExpressionJson(items: ConceptSetItem[]) {
  if (isPreviewing.value || !store.currentSet) return

  store.currentSet.items = items.map(item => ({ ...item }))
  markEdited()
  activeTab.value = 'selected'
  showExpressionJsonDialog.value = false
}

// ============================================================================
// Import helpers (shared)
// ============================================================================

// Add resolved Concept[] to the set and surface them on the Selected tab.
// `addConceptToSet` skips concepts already in the set, so re-pasting is safe.
function applyConceptsToSet(concepts: Concept[], flags?: ConceptAddFlags) {
  for (const concept of concepts) {
    store.addConceptToSet(concept, flags)
  }
  markEdited()
  activeTab.value = 'selected'
}

// ============================================================================
// Bulk paste IDs
// ============================================================================

// Re-resolving is required after any edit, so reset the resolved/unresolved
// state when the textarea changes. Keeps the action button showing "Resolve"
// until the user re-validates the (possibly corrected) input.
watch(pasteInput, () => {
  if (pasteResolved.value.length || pasteUnresolved.value.length) {
    pasteResolved.value = []
    pasteUnresolved.value = []
  }
})

async function resolvePastedIds() {
  const ids = parsePastedIds(pasteInput.value)
  if (ids.length === 0) {
    pasteResolved.value = []
    pasteUnresolved.value = []
    return
  }

  pasteResolving.value = true
  try {
    // Resolve the whole batch in ONE request via the lookup/identifiers
    // endpoint rather than N individual GETs. The endpoint only returns rows
    // for IDs it can resolve, so anything missing from the response is
    // reported as unresolved.
    if (!sourceKey.value) throw new Error(tv('conceptSets.noVocabularySource'))
    const concepts = await getConceptsByIds(sourceKey.value, ids)
    const found = new Set(concepts.map(c => c.conceptId))
    pasteResolved.value = concepts
    pasteUnresolved.value = ids.filter(id => !found.has(id))
  } catch (err) {
    logger.error('ConceptSetEditor', 'Failed to resolve pasted IDs', err)
    pasteResolved.value = []
    pasteUnresolved.value = ids
  } finally {
    pasteResolving.value = false
  }
}

function applyPastedConcepts() {
  applyConceptsToSet(pasteResolved.value, pasteAddFlags.value)
  closePasteDialog()
}

function closePasteDialog() {
  showPasteDialog.value = false
  pasteInput.value = ''
  pasteResolved.value = []
  pasteUnresolved.value = []
  pasteResolving.value = false
  pasteAddFlags.value = {
    isExcluded: false,
    includeDescendants: false,
    includeMapped: false,
  }
}

// ============================================================================
// Import by source code
// ============================================================================

// Same reset as pasteInput above: a corrected code should re-enable resolving.
watch(sourceCodeInput, () => {
  if (sourceCodeResolved.value.length || sourceCodeUnresolved.value.length) {
    sourceCodeResolved.value = []
    sourceCodeUnresolved.value = []
    sourceCodeSelectedIds.value = []
    sourceCodeAddFlags.value = {
      isExcluded: false,
      includeDescendants: false,
      includeMapped: false,
    }
    clearSourceCodeFilters()
    resetSourceCodeMappings()
  }
})

function resetSourceCodeMappings() {
  sourceCodeMappingsRequest++
  sourceCodeStandardsBySource.value = new Map()
  sourceCodeMappingsLoading.value = false
  sourceCodeMappingsFailed.value = false
  sourceCodeImportTarget.value = 'source'
}

// A failed mapping lookup must not block the import: the source concepts stay
// addable and the dialog reports that the mappings are unavailable.
async function loadSourceCodeMappings(concepts: Concept[]) {
  resetSourceCodeMappings()
  if (concepts.length === 0) return
  const request = sourceCodeMappingsRequest
  sourceCodeMappingsLoading.value = true
  try {
    if (!sourceKey.value) throw new Error(tv('conceptSets.noVocabularySource'))
    const mappings = await getStandardConceptMappings(
      sourceKey.value,
      concepts.map(concept => concept.conceptId)
    )
    if (request !== sourceCodeMappingsRequest) return
    sourceCodeStandardsBySource.value = indexStandardConceptsBySource(mappings)
  } catch (err) {
    if (request !== sourceCodeMappingsRequest) return
    logger.error('ConceptSetEditor', 'Failed to resolve standard concept mappings', err)
    sourceCodeMappingsFailed.value = true
  } finally {
    if (request === sourceCodeMappingsRequest) {
      sourceCodeMappingsLoading.value = false
    }
  }
}

async function resolvePastedSourceCodes() {
  const codes = parsePastedSourceCodes(sourceCodeInput.value)
  if (codes.length === 0) {
    sourceCodeResolved.value = []
    sourceCodeUnresolved.value = []
    return
  }

  sourceCodeResolving.value = true
  try {
    if (!sourceKey.value) throw new Error(tv('conceptSets.noVocabularySource'))
    const concepts = await getConceptsBySourceCodes(sourceKey.value, codes)
    // The vocabulary stores a canonical code that can differ from the typed one
    // only in case/whitespace (matching is commonly case-insensitive), so compare
    // normalized forms — otherwise a code that *did* resolve is wrongly flagged
    // as "Not found".
    const normalize = (code: string) => code.trim().toLowerCase()
    const found = new Set(concepts.map(c => normalize(c.conceptCode ?? '')))
    sourceCodeResolved.value = concepts
    sourceCodeUnresolved.value = codes.filter(code => !found.has(normalize(code)))
    sourceCodeSelectedIds.value = []
    clearSourceCodeFilters()
  } catch (err) {
    logger.error('ConceptSetEditor', 'Failed to resolve pasted source codes', err)
    sourceCodeResolved.value = []
    sourceCodeUnresolved.value = codes
    sourceCodeSelectedIds.value = []
    clearSourceCodeFilters()
  } finally {
    sourceCodeResolving.value = false
  }
  await loadSourceCodeMappings(sourceCodeResolved.value)
}

function applySourceCodeConcepts() {
  applyConceptsToSet(sourceCodeConceptsToAdd.value, sourceCodeAddFlags.value)
  closeSourceCodeDialog()
}

function closeSourceCodeDialog() {
  showSourceCodeDialog.value = false
  sourceCodeInput.value = ''
  sourceCodeResolved.value = []
  sourceCodeUnresolved.value = []
  sourceCodeSelectedIds.value = []
  clearSourceCodeFilters()
  sourceCodeResolving.value = false
  resetSourceCodeMappings()
}

// ============================================================================
// Import by JSON (concept set expression)
// ============================================================================

// Re-parsing is required after any edit, so reset the parsed state when the
// textarea changes. Keeps the action button showing "Parse" until the user
// re-validates the (possibly different) JSON.
watch(jsonInput, () => {
  if (jsonParsed.value) {
    jsonParsed.value = false
    jsonItems.value = []
    jsonError.value = ''
  }
})

function parseJsonImport() {
  const result = parseConceptSetJson(jsonInput.value)
  jsonParsed.value = true
  if (result.ok) {
    jsonItems.value = result.items
    jsonError.value = ''
  } else {
    jsonItems.value = []
    jsonError.value = result.error ?? 'Invalid concept set JSON.'
  }
}

function applyJsonItems(mode: 'append' | 'overwrite') {
  if (!store.currentSet) return

  const imported = jsonItems.value.map(item => ({ ...item }))
  if (mode === 'overwrite') {
    store.applyProposal({ items: imported })
  } else {
    const additions = imported.filter(item =>
      !store.currentSet!.items.some(existing => sameConceptSetItem(existing, item))
    )
    store.currentSet.items.push(...additions)
  }
  markEdited()
  activeTab.value = 'selected'
  closeJsonDialog()
}

function sameConceptSetItem(a: ConceptSetItem, b: ConceptSetItem) {
  return (
    a.conceptId === b.conceptId &&
    !!a.isExcluded === !!b.isExcluded &&
    !!a.includeDescendants === !!b.includeDescendants &&
    !!a.includeMapped === !!b.includeMapped
  )
}

function onOptimizeOverwrite(items: ConceptSetItem[]) {
  store.applyProposal({ items })
  markEdited()
  activeTab.value = 'selected'
  showOptimizeDialog.value = false
}

async function onOptimizeCreate(payload: { name: string; items: ConceptSetItem[] }) {
  optimizeSaving.value = true
  try {
    const created = await store.create(payload)
    if (!created) {
      notify.danger(tv('cs.manager.optimizeCreateFailed'), {
        message: store.error ?? undefined,
      })
      return
    }
    showOptimizeDialog.value = false
    hasUnsavedChanges.value = false
    activeTab.value = 'selected'
    notify.success(
      tv('cs.manager.optimizeCreated', { name: created.name })
    )
    emit('created-copy', created)
  } finally {
    optimizeSaving.value = false
  }
}

function closeJsonDialog() {
  showJsonDialog.value = false
  jsonInput.value = ''
  jsonItems.value = []
  jsonError.value = ''
  jsonParsed.value = false
}

// Loads through the service rather than store.fetchOne: fetchOne replaces
// store.currentSet, which is the set this editor is editing.
async function onRepositoryConceptSetSelected(selected: ConceptSetListItem) {
  showRepositoryPicker.value = false
  loading.value = true
  let fetched: ConceptSet | null
  try {
    fetched = await getConceptSetById(selected.id)
  } finally {
    loading.value = false
  }
  if (!fetched) {
    notify.danger(tv('cs.manager.importFromRepositoryFailed', { name: selected.name }))
    return
  }

  pendingRepositoryImport.value = { name: fetched.name || selected.name, items: fetched.items ?? [] }
  if ((store.currentSet?.items.length ?? 0) === 0) {
    applyRepositoryImport('overwrite')
    return
  }
  showRepositoryImportConfirm.value = true
}

function cancelRepositoryImport() {
  showRepositoryImportConfirm.value = false
  pendingRepositoryImport.value = null
}

function applyRepositoryImport(mode: 'append' | 'overwrite') {
  const pending = pendingRepositoryImport.value
  if (!pending || !store.currentSet) return cancelRepositoryImport()

  const imported = pending.items.map(item => ({ ...item }))
  if (mode === 'overwrite') {
    store.applyProposal({ items: imported })
  } else {
    // A concept can legitimately appear in several rows with different flags,
    // so only exact concept-and-flags repeats are skipped.
    const additions = imported.filter(item =>
      !store.currentSet!.items.some(existing => sameConceptSetItem(existing, item))
    )
    store.currentSet.items.push(...additions)
  }

  const missingIds = imported.filter(isConceptMissing).map(item => item.conceptId)
  if (missingIds.length > 0) {
    notify.warning(tv('components.cohortBuilder.conceptSetMissingConcepts', { name: pending.name }), {
      message: tv('components.cohortBuilder.conceptSetMissingConceptsDetail', { ids: missingIds.join(', ') }),
    })
  }

  markEdited()
  activeTab.value = 'selected'
  cancelRepositoryImport()
}
</script>

<style scoped>
.cs-editor {
  background: rgb(var(--v-theme-surface));
}

.cs-editor__page {
  min-height: calc(100vh - 180px);
  background: rgb(var(--v-theme-surface));
}

.cs-editor__page .cs-editor__shell {
  min-height: calc(100vh - 180px);
}

.cs-editor__page .cs-editor__rail {
  display: none;
}

.cs-editor__shell {
  display: flex;
  height: 100%;
  min-height: 0;
}

.cs-editor__rail {
  width: 52px;
  flex: 0 0 52px;
  border-right: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  background: linear-gradient(180deg, rgba(var(--v-theme-primary), 0.12), rgba(var(--v-theme-primary), 0.04));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px 0;
}

.cs-editor__rail-text {
  writing-mode: vertical-rl;
  transform: rotate(180deg);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), 0.72);
}

.cs-editor__content {
  flex: 1 1 auto;
  min-width: 0;
}

/* Header: eyebrow + accent rule + inline-edit title + action row.
 * Matches the page-shell hero header styling so the drawer feels
 * like a continuation of the workspace, not a different surface. */
.cs-editor__header {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 24px 28px 16px;
}

.cs-editor__title-block {
  flex: 1;
  min-width: 0;
}

.cs-editor__eyebrow-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.cs-editor__accent-rule {
  display: inline-block;
  width: 28px;
  height: 2px;
  background-color: rgb(var(--v-theme-orange));
  border-radius: 2px;
}

.cs-editor__authorship {
  margin-top: 4px;
}

.cs-editor__title-error {
  margin: 4px 0 0;
  font-size: 12px;
  color: rgb(var(--v-theme-error));
}

.cs-editor__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  padding-top: 4px;
}

/* Tabs rail nests against the page-shell visuals; pull the rail
 * across the full drawer width (cancel header padding) and keep
 * the same border-bottom treatment used in the outer page tabs. */
.cs-editor__tabs-rail {
  display: flex;
  align-items: center;
  padding-inline: 28px;
}

.cs-editor__tab-count {
  margin-inline-start: 8px;
  height: 18px !important;
  font-size: 11px !important;
  letter-spacing: 0.02em;
}

.cs-editor__main {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.cs-editor__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 28px 28px;
}

/* Concept detail takes the place of the tabs menu + body within
 * cs-editor__main, leaving the editor header (title / save / close) visible
 * above it. It is in normal flow, not overlaid on the hidden tabs, so its
 * height follows its own content rather than whatever the active tab happened
 * to render (e.g. a one-row search result).
 *
 * In the drawer the editor has a bounded height, so this is the scroll
 * container. On the full page it must not be: the page itself scrolls, and an
 * inner scroller would produce a second, nested scrollbar.
 *
 * No top padding here: ConceptDetailHeader inside is position: sticky:
 * top: 0, and a sticky element's offset is measured from the padding
 * edge of its nearest scrolling ancestor. Top padding on this element
 * would leave a permanent gap above the stuck header, exposing this
 * container's own background as you scroll (#253). */
.cs-editor__detail {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  background: rgb(var(--v-theme-surface));
  padding: 0 28px 28px;
}
.cs-editor__page .cs-editor__detail {
  overflow-y: visible;
}
/* On the full page the header sticks to the window, so it must sit below
 * the sticky app nav bar rather than slide underneath it. */
.cs-editor__page .cs-editor__detail :deep(.concept-detail-header) {
  top: var(--atlas-nav-height, 60px);
}
.cs-editor__inline-detail-toolbar {
  padding: 4px 0 12px;
  border-bottom: 1px solid rgb(var(--v-theme-outline-variant));
  margin-bottom: 12px;
}

/* Paste IDs dialog */
.cs-paste__hint {
  margin: 0 0 12px;
  font-size: 13px;
  color: rgb(var(--v-theme-on-surface-variant));
}
.cs-paste__textarea :deep(textarea) {
  font-family: var(--v-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 13px;
}
.cs-paste__summary {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cs-paste__summary-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.cs-paste__summary-row--ok {
  color: rgb(var(--v-theme-success, 76, 175, 80));
}
.cs-paste__summary-row--err {
  color: rgb(var(--v-theme-error));
  word-break: break-word;
}
</style>
