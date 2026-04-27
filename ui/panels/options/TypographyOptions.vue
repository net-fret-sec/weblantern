<script lang="ts" setup>
import { ref, watch } from "vue"
import type { TypoPreset } from "../../../tools/typography/index"

const emit = defineEmits<{
  update: [options: { presets: TypoPreset[]; analyzeOverflows: boolean }]
}>()

const presetDefs: { value: TypoPreset; label: string }[] = [
  { value: "wcag-spacing", label: "Espacement WCAG 1.4.12" },
  { value: "readable-font", label: "Police lisible (Atkinson)" },
  { value: "enlarged-text", label: "Texte agrandi ×1.25" },
  { value: "limited-width", label: "Largeur limitée (65ch)" },
  { value: "no-justify", label: "Sans justification" },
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
        {{ p.label }}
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
        Analyser les débordements maintenant
      </label>
    </div>
  </div>
</template>
