<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { AnalysisResult } from '../../../shared/types'
import { downloadTypographyExport } from '../../state/toolExport'

const props = defineProps<{ results: AnalysisResult[] }>()
const { t } = useI18n()

function exportJSON(): void {
  void downloadTypographyExport(props.results)
}
</script>

<template>
  <section class="mb-3">
    <div class="d-flex align-items-center justify-content-between mb-1">
      <h6 class="mb-0 small fw-semibold">{{ t("typographyResults.title", { count: results.length }) }}</h6>
      <button
        class="btn btn-outline-secondary btn-sm py-0"
        :disabled="results.length === 0"
        @click="exportJSON"
      >
        {{ t("common.actions.exportJson") }}
      </button>
    </div>

    <div
      v-for="(result, i) in results"
      :key="i"
      class="border rounded px-2 py-1 mb-1 small"
      :class="{
        'border-warning': result.type === 'warning',
        'border-danger': result.type === 'error',
      }"
    >
      <div>{{ result.message }}</div>
      <div v-if="result.element" class="text-body-secondary mt-1" style="font-size: 0.75rem">
        {{ result.element.selector }}
        <span v-if="result.element.textContent"> — "{{ result.element.textContent }}"</span>
      </div>
    </div>
  </section>
</template>
