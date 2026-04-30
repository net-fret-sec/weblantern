<script lang="ts" setup>
import { ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import type { TypoPreset } from "../../../tools/typography/index"

const emit = defineEmits<{
  update: [options: { presets: TypoPreset[]; analyzeOverflows: boolean }]
}>()

const { t } = useI18n()

const presetDefs: { value: TypoPreset; labelKey: string }[] = [
  { value: "wcag-spacing", labelKey: "typographyOptions.presets.wcagSpacing" },
  { value: "readable-font", labelKey: "typographyOptions.presets.readableFont" },
  { value: "enlarged-text", labelKey: "typographyOptions.presets.enlargedText" },
  { value: "limited-width", labelKey: "typographyOptions.presets.limitedWidth" },
  { value: "no-justify", labelKey: "typographyOptions.presets.noJustify" },
]

const selected = ref<Set<TypoPreset>>(new Set())
const analyzeOverflows = ref(false)

function toggle(preset: TypoPreset): void {
  if (selected.value.has(preset)) selected.value.delete(preset)
  else selected.value.add(preset)
  emitUpdate()
}

function emitUpdate(): void {
  emit("update", {
    presets: [...selected.value],
    analyzeOverflows: analyzeOverflows.value,
  })
}

watch(analyzeOverflows, emitUpdate)
</script>

<template>
  <div class="typography-options">
    <div v-for="p in presetDefs" :key="p.value" class="form-check mb-1">
      <input
        :id="`typo-${p.value}`"
        class="form-check-input"
        type="checkbox"
        :checked="selected.has(p.value)"
        @change="toggle(p.value)"
      />
      <label :for="`typo-${p.value}`" class="form-check-label small">
        {{ t(p.labelKey) }}
      </label>
    </div>

    <hr class="my-2" />

    <div class="form-check">
      <input
        id="typo-analyze"
        v-model="analyzeOverflows"
        class="form-check-input"
        type="checkbox"
      />
      <label for="typo-analyze" class="form-check-label small">
        {{ t("typographyOptions.analyzeNow") }}
      </label>
    </div>
  </div>
</template>
