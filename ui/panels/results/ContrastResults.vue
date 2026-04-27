<script lang="ts" setup>
import type { AnalysisResult } from "../../../shared/types"

defineProps<{ results: AnalysisResult[] }>()

const typeClass: Record<string, string> = {
  info: "text-success",
  warning: "text-warning",
  error: "text-danger",
  unknown: "text-body-secondary",
}

const typeLabel: Record<string, string> = {
  info: "OK",
  warning: "Attention",
  error: "Échec",
  unknown: "?",
}
</script>

<template>
  <section class="mb-3">
    <h6 class="small fw-semibold mb-1">Inspecteur de contraste</h6>

    <div
      v-for="(result, i) in results"
      :key="i"
      class="border rounded px-2 py-1 mb-1 small"
    >
      <span :class="typeClass[result.type]" class="fw-semibold me-1">
        [{{ typeLabel[result.type] }}]
      </span>
      {{ result.message }}
      <div
        v-if="result.element"
        class="text-body-secondary mt-1"
        style="font-size: 0.7rem"
      >
        {{ result.element.selector }}
      </div>
    </div>
  </section>
</template>
