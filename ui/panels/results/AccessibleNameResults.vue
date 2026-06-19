<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { AccessibleNameInspection } from '../../../shared/types'

defineProps<{
  inspection: AccessibleNameInspection | null
}>()

const emit = defineEmits<{
  addInspection: [inspection: AccessibleNameInspection]
}>()

const { t } = useI18n()
</script>

<template>
  <section class="mb-3">
    <div v-if="!inspection" class="text-body-secondary text-center py-4 small">
      {{ t('accessibleNameExplorer.empty') }}
    </div>

    <article v-else class="border rounded px-2 py-2 small">
      <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
        <div>
          <div class="fw-semibold">{{ inspection.element.selector }}</div>
          <div class="text-body-secondary">{{ inspection.element.tagName }}</div>
        </div>
        <button
          class="btn btn-sm btn-outline-secondary py-0"
          type="button"
          :aria-label="t('accessibleNameExplorer.addToLogAria', { selector: inspection.element.selector })"
          :title="t('accessibleNameExplorer.addToLog')"
          @click="emit('addInspection', inspection)"
        >
          <i class="bi bi-flag" aria-hidden="true" />
        </button>
      </div>

      <dl class="mb-2">
        <div class="d-flex gap-2">
          <dt class="name-result-label">{{ t('accessibleNameExplorer.role') }}</dt>
          <dd class="mb-1">{{ inspection.role || t('contrastResults.na') }}</dd>
        </div>
        <div class="d-flex gap-2">
          <dt class="name-result-label">{{ t('accessibleNameExplorer.name') }}</dt>
          <dd class="mb-1">{{ inspection.name || t('contrastResults.na') }}</dd>
        </div>
        <div class="d-flex gap-2">
          <dt class="name-result-label">{{ t('accessibleNameExplorer.description') }}</dt>
          <dd class="mb-1">{{ inspection.description || t('contrastResults.na') }}</dd>
        </div>
      </dl>

      <div class="mb-2">
        <div class="fw-semibold">{{ t('accessibleNameExplorer.nameSources') }}</div>
        <div v-if="inspection.nameSources.length === 0" class="text-body-secondary">
          {{ t('accessibleNameExplorer.noSources') }}
        </div>
        <div v-for="source in inspection.nameSources" :key="`${source.source}-${source.value}`">
          <span class="font-monospace text-body-secondary">{{ source.source }}</span>
          <span class="ms-1">{{ source.value }}</span>
        </div>
      </div>

      <div>
        <div class="fw-semibold">{{ t('accessibleNameExplorer.descriptionSources') }}</div>
        <div v-if="inspection.descriptionSources.length === 0" class="text-body-secondary">
          {{ t('accessibleNameExplorer.noSources') }}
        </div>
        <div v-for="source in inspection.descriptionSources" :key="`${source.source}-${source.value}`">
          <span class="font-monospace text-body-secondary">{{ source.source }}</span>
          <span class="ms-1">{{ source.value }}</span>
        </div>
      </div>
    </article>
  </section>
</template>
