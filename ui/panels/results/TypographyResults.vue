<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { AnalysisResult } from '../../../shared/types'

defineProps<{ results: AnalysisResult[] }>()
const { t } = useI18n()
</script>

<template>
  <section class="mb-3">
    <h6 class="small fw-semibold mb-1">{{ t("typographyResults.title", { count: results.length }) }}</h6>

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
      <div v-if="result.element" class="text-body-secondary mt-1" style="font-size:.7rem">
        {{ result.element.selector }}
        <span v-if="result.element.textContent"> — "{{ result.element.textContent }}"</span>
      </div>
    </div>
  </section>
</template>
