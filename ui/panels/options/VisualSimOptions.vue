<script lang="ts" setup>
import { computed, ref, watch } from "vue"
import type { SimPreset } from "../../../tools/visual-sim/index"

interface VisualSimPanelOptions {
  preset: SimPreset
  intensity: number
  tunnelRadius?: number
  glareStrength?: number
  floaterDensity?: number
  floaterSpeed?: number
  floaterOpacity?: number
}

const props = defineProps<{
  initialOptions?: VisualSimPanelOptions
}>()

const emit = defineEmits<{
  update: [
    options: {
      preset: SimPreset
      intensity: number
      tunnelRadius: number
      glareStrength: number
      floaterDensity: number
      floaterSpeed: number
      floaterOpacity: number
    },
  ]
}>()

const preset = ref<SimPreset>("grayscale")
const intensity = ref(1)
const tunnelRadius = ref(0.5)
const glareStrength = ref(0.65)
const floaterDensity = ref(0.45)
const floaterSpeed = ref(0.45)
const floaterOpacity = ref(0.5)
const isHydrating = ref(false)

const presets: { value: SimPreset; label: string }[] = [
  { value: "grayscale", label: "Niveaux de gris" },
  { value: "protanopia", label: "Protanopie (rouge-vert)" },
  { value: "deuteranopia", label: "Deutéranopie (vert-rouge)" },
  { value: "tritanopia", label: "Tritanopie (bleu-jaune)" },
  { value: "low-contrast", label: "Faible contraste" },
  { value: "blur", label: "Flou (cataracte légère)" },
  { value: "tunnel-vision-mouse", label: "Vision tunnel" },
  { value: "peripheral-blur-mouse", label: "Flou périphérique (suivi souris)" },
  { value: "glare", label: "Éblouissement" },
  { value: "floaters", label: "Floaters (liquide oculaire)" },
]

const isMouseCenterPreset = computed(
  () => preset.value === "tunnel-vision-mouse" || preset.value === "peripheral-blur-mouse",
)
const isGlarePreset = computed(() => preset.value === "glare")
const isFloatersPreset = computed(() => preset.value === "floaters")

watch(
  () => props.initialOptions,
  (options) => {
    if (!options) return
    isHydrating.value = true
    preset.value = options.preset
    intensity.value = options.intensity
    tunnelRadius.value = options.tunnelRadius ?? 0.5
    glareStrength.value = options.glareStrength ?? 0.65
    floaterDensity.value = options.floaterDensity ?? 0.45
    floaterSpeed.value = options.floaterSpeed ?? 0.45
    floaterOpacity.value = options.floaterOpacity ?? 0.5
    queueMicrotask(() => {
      isHydrating.value = false
    })
  },
  { immediate: true, deep: true },
)

watch(
  [
    preset,
    intensity,
    tunnelRadius,
    glareStrength,
    floaterDensity,
    floaterSpeed,
    floaterOpacity,
  ],
  () => {
    if (isHydrating.value) return
    emit("update", {
      preset: preset.value,
      intensity: intensity.value,
      tunnelRadius: tunnelRadius.value,
      glareStrength: glareStrength.value,
      floaterDensity: floaterDensity.value,
      floaterSpeed: floaterSpeed.value,
      floaterOpacity: floaterOpacity.value,
    })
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

    <template v-if="isMouseCenterPreset">
      <label for="sim-tunnel-radius" class="form-label small mb-1">
        Rayon net central : {{ Math.round(tunnelRadius * 100) }}%
      </label>
      <input
        id="sim-tunnel-radius"
        v-model.number="tunnelRadius"
        type="range"
        min="0"
        max="1"
        step="0.05"
        class="form-range"
      />
    </template>

    <template v-if="isGlarePreset">
      <label for="sim-glare-strength" class="form-label small mb-1">
        Force de l'éblouissement : {{ Math.round(glareStrength * 100) }}%
      </label>
      <input
        id="sim-glare-strength"
        v-model.number="glareStrength"
        type="range"
        min="0"
        max="1"
        step="0.05"
        class="form-range"
      />
    </template>

    <template v-if="isFloatersPreset">
      <label for="sim-floater-density" class="form-label small mb-1">
        Densité des floaters : {{ Math.round(floaterDensity * 100) }}%
      </label>
      <input
        id="sim-floater-density"
        v-model.number="floaterDensity"
        type="range"
        min="0"
        max="1"
        step="0.05"
        class="form-range"
      />

      <label for="sim-floater-speed" class="form-label small mb-1">
        Vitesse des floaters : {{ Math.round(floaterSpeed * 100) }}%
      </label>
      <input
        id="sim-floater-speed"
        v-model.number="floaterSpeed"
        type="range"
        min="0"
        max="1"
        step="0.05"
        class="form-range"
      />

      <label for="sim-floater-opacity" class="form-label small mb-1">
        Opacité des floaters : {{ Math.round(floaterOpacity * 100) }}%
      </label>
      <input
        id="sim-floater-opacity"
        v-model.number="floaterOpacity"
        type="range"
        min="0"
        max="1"
        step="0.05"
        class="form-range"
      />
    </template>
  </div>
</template>
