<script lang="ts" setup>
import { useI18n } from "vue-i18n"
import type { FocusEventMessage } from "../../../shared/messages"

const props = defineProps<{
  events: FocusEventMessage[]
}>()

const { t } = useI18n()

function exportJSON(): void {
  const blob = new Blob([JSON.stringify(props.events, null, 2)], {
    type: "application/json",
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `focus-path-${Date.now()}.json`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <section class="mb-3">
    <div class="d-flex align-items-center justify-content-between mb-1">
      <h6 class="mb-0 small fw-semibold">
        {{ t("focusPathResults.title", { count: events.length }) }}
      </h6>
      <button class="btn btn-outline-secondary btn-sm py-0" @click="exportJSON">
        {{ t("focusPathResults.exportJson") }}
      </button>
    </div>

    <ol
      class="list-group list-group-flush list-group-numbered"
      style="max-height: 240px; overflow-y: auto"
    >
      <li
        v-for="ev in events"
        :key="ev.sequence"
        class="list-group-item px-2 py-1 small"
        :class="{
          'list-group-item-warning': !ev.isVisible || !ev.isInViewport,
        }"
      >
        <span class="fw-medium">{{ ev.element.tagName }}</span>
        <span v-if="ev.element.id" class="text-body-secondary ms-1"
          >#{{ ev.element.id }}</span
        >
        <span v-if="ev.element.ariaLabel" class="text-body-secondary ms-1"
          >"{{ ev.element.ariaLabel }}"</span
        >
        <span
          v-if="!ev.isVisible"
          class="badge bg-danger ms-1 text-white"
          style="font-size: 0.6rem"
          >{{ t("focusPathResults.focusInvisible") }}</span
        >
        <span
          v-if="!ev.isInViewport"
          class="badge bg-warning ms-1"
          style="font-size: 0.6rem"
          >{{ t("focusPathResults.outOfViewport") }}</span
        >
      </li>
    </ol>
  </section>
</template>
