<script lang="ts" setup>
import { ref, watch } from "vue"
import type { SimPreset } from "../../../tools/visual-sim/index"

interface VisualSimPanelOptions {
  preset: SimPreset
  intensity: number
}

const props = defineProps<{
  initialOptions?: VisualSimPanelOptions
}>()

const emit = defineEmits<{
  update: [options: { preset: SimPreset; intensity: number }]
}>()

const preset = ref<SimPreset>("grayscale")
const intensity = ref(1)
const isHydrating = ref(false)

const presets: { value: SimPreset; label: string }[] = [
  { value: "grayscale", label: "Niveaux de gris" },
  { value: "protanopia", label: "Protanopie (rouge-vert)" },
  { value: "deuteranopia", label: "Deutéranopie (vert-rouge)" },
  { value: "tritanopia", label: "Tritanopie (bleu-jaune)" },
  { value: "low-contrast", label: "Faible contraste" },
  { value: "blur", label: "Flou (cataracte légère)" },
  { value: "tunnel-vision", label: "Vision tunnel" },
]

watch(
  () => props.initialOptions,
  (options) => {
    if (!options) return
    isHydrating.value = true
    preset.value = options.preset
    intensity.value = options.intensity
    queueMicrotask(() => {
      isHydrating.value = false
    })
  },
  { immediate: true, deep: true },
)

watch(
  [preset, intensity],
  () => {
    if (isHydrating.value) return
    emit("update", { preset: preset.value, intensity: intensity.value })
  },
)
</script>

<template>
  <div class="visual-sim-options">
    <p
      class="text-warning-emphasis bg-warning-subtle rounded px-2 py-1 small mb-2"
    >
      Simulations approximatives — usage pédagogique uniquement.
    </p>

    <label for="sim-preset" class="form-label small mb-1"
      >Type de simulation</label
    >
    <select
      id="sim-preset"
      v-model="preset"
      class="form-select form-select-sm mb-2"
    >
      <option v-for="p in presets" :key="p.value" :value="p.value">
        {{ p.label }}
      </option>
    </select>

    <label for="sim-intensity" class="form-label small mb-1">
      Intensité : {{ Math.round(intensity * 100) }}%
    </label>
    <input
      id="sim-intensity"
      v-model.number="intensity"
      type="range"
      min="0"
      max="1"
      step="0.05"
      class="form-range"
    />
  </div>
</template>
