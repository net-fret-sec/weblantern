<script lang="ts" setup>
import { nextTick, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import type { FocusEventRecordedEvent } from "../../../shared/messages"
import { downloadFocusPathExport } from "../../state/toolExport"

const props = defineProps<{
  events: FocusEventRecordedEvent[]
}>()

const { t } = useI18n()
const listRef = ref<HTMLOListElement | null>(null)

function hasKeyboardWarning(ev: FocusEventRecordedEvent): boolean {
  if (ev.focusSignal === "keyboard-return" || ev.focusSignal === "keyboard-loop") {
    return true
  }
  return !ev.focusSignal && Boolean(ev.keyboardTrapLikely)
}

function isWarningRow(ev: FocusEventRecordedEvent): boolean {
  return !ev.isVisible || !ev.isInViewport || hasKeyboardWarning(ev)
}

function exportJSON(): void {
  void downloadFocusPathExport(props.events)
}

watch(
  () => props.events.length,
  async (count) => {
    if (count === 0) return
    await nextTick()
    const list = listRef.value
    if (!list) return
    list.scrollTop = list.scrollHeight
  },
  { flush: "post" },
)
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
      ref="listRef"
      class="list-group list-group-flush list-group-numbered"
      style="max-height: 240px; overflow-y: auto"
    >
      <li
        v-for="ev in events"
        :key="ev.sequence"
        class="list-group-item px-2 py-1 small"
        :class="{
          'list-group-item-warning': isWarningRow(ev),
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
          style="font-size: 0.75rem"
          >{{ t("focusPathResults.focusInvisible") }}</span
        >
        <span
          v-if="!ev.isInViewport"
          class="badge bg-warning ms-1"
          style="font-size: 0.75rem"
          >{{ t("focusPathResults.outOfViewport") }}</span
        >
        <span
          v-if="ev.focusSignal === 'keyboard-return'"
          class="badge bg-warning ms-1"
          style="font-size: 0.75rem"
          >{{ t("focusPathResults.keyboardReturn") }}</span
        >
        <span
          v-if="ev.focusSignal === 'keyboard-loop'"
          class="badge bg-danger ms-1"
          style="font-size: 0.75rem"
          >{{ t("focusPathResults.keyboardLoop") }}</span
        >
        <span
          v-if="!ev.focusSignal && ev.keyboardTrapLikely"
          class="badge bg-warning ms-1"
          style="font-size: 0.75rem"
          >{{ t("focusPathResults.keyboardReturn") }}</span
        >
        <span
          v-if="ev.focusSignal === 'pointer' || (!ev.focusSignal && ev.inputSource === 'pointer')"
          class="badge bg-secondary ms-1"
          style="font-size: 0.75rem"
          >{{ t("focusPathResults.pointerFocus") }}</span
        >
        <span
          v-if="ev.focusSignal === 'programmatic' || (!ev.focusSignal && ev.inputSource === 'programmatic')"
          class="badge bg-info ms-1"
          style="font-size: 0.75rem"
          >{{ t("focusPathResults.programmaticFocus") }}</span
        >
      </li>
    </ol>
  </section>
</template>
