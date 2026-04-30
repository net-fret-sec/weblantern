<script lang="ts" setup>
import { computed, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import type {
  SimPreset,
  VisualSimIntensityByPreset,
  IntensityAdjustableSimPreset,
} from "../../../tools/visual-sim/index"

interface VisualSimPanelOptions {
  preset: SimPreset
  intensity: number
  intensityByPreset?: Partial<VisualSimIntensityByPreset>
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
      intensityByPreset: VisualSimIntensityByPreset
      tunnelRadius: number
      glareStrength: number
      floaterDensity: number
      floaterSpeed: number
      floaterOpacity: number
    },
  ]
}>()

const { t } = useI18n()

const preset = ref<SimPreset>("grayscale")
const intensity = ref(1)
const tunnelRadius = ref(0.5)
const glareStrength = ref(0.65)
const floaterDensity = ref(0.45)
const floaterSpeed = ref(0.45)
const floaterOpacity = ref(0.5)
const intensityByPreset = ref<VisualSimIntensityByPreset>({
  grayscale: 0.7,
  "low-contrast": 0.55,
  blur: 0.45,
  "tunnel-vision-mouse": 0.6,
  "peripheral-blur-mouse": 0.55,
  glare: 0.5,
  floaters: 0.5,
})
const isHydrating = ref(false)

const presetItems: { value: SimPreset; labelKey: string }[] = [
  { value: "grayscale", labelKey: "visualSim.presets.grayscale" },
  { value: "protanopia", labelKey: "visualSim.presets.protanopia" },
  { value: "deuteranopia", labelKey: "visualSim.presets.deuteranopia" },
  { value: "tritanopia", labelKey: "visualSim.presets.tritanopia" },
  { value: "low-contrast", labelKey: "visualSim.presets.lowContrast" },
  { value: "blur", labelKey: "visualSim.presets.blur" },
  { value: "tunnel-vision-mouse", labelKey: "visualSim.presets.tunnelVisionMouse" },
  {
    value: "peripheral-blur-mouse",
    labelKey: "visualSim.presets.peripheralBlurMouse",
  },
  { value: "glare", labelKey: "visualSim.presets.glare" },
  { value: "floaters", labelKey: "visualSim.presets.floaters" },
]

const presets = computed(() =>
  presetItems.map((item) => ({
    value: item.value,
    label: t(item.labelKey),
  })),
)

const isMouseCenterPreset = computed(
  () => preset.value === "tunnel-vision-mouse" || preset.value === "peripheral-blur-mouse",
)
const isColorBlindnessPreset = computed(
  () =>
    preset.value === "protanopia" ||
    preset.value === "deuteranopia" ||
    preset.value === "tritanopia",
)
const isIntensityAdjustable = computed(() => !isColorBlindnessPreset.value)
const isGlarePreset = computed(() => preset.value === "glare")
const isFloatersPreset = computed(() => preset.value === "floaters")

const DEFAULT_INTENSITY_BY_PRESET: Record<IntensityAdjustableSimPreset, number> = {
  grayscale: 1,
  "low-contrast": 0.5,
  blur: 0.5,
  "tunnel-vision-mouse": 0.5,
  "peripheral-blur-mouse": 0.5,
  glare: 0.5,
  floaters: 0.5,
}

const DEFAULT_TUNNEL_RADIUS_BY_PRESET = {
  "tunnel-vision-mouse": 0.5,
  "peripheral-blur-mouse": 0.5,
} as const

const DEFAULT_NON_ADJUSTABLE_INTENSITY = 1
const DEFAULT_GLARE_STRENGTH = 0.5
const DEFAULT_FLOATER_DENSITY = 0.5
const DEFAULT_FLOATER_SPEED = 0.5
const DEFAULT_FLOATER_OPACITY = 0.5

function isIntensityAdjustablePreset(
  candidate: SimPreset,
): candidate is IntensityAdjustableSimPreset {
  return (
    candidate === "grayscale" ||
    candidate === "low-contrast" ||
    candidate === "blur" ||
    candidate === "tunnel-vision-mouse" ||
    candidate === "peripheral-blur-mouse" ||
    candidate === "glare" ||
    candidate === "floaters"
  )
}

type ResettableField =
  | "intensity"
  | "tunnelRadius"
  | "glareStrength"
  | "floaterDensity"
  | "floaterSpeed"
  | "floaterOpacity"

function getDefaultIntensityForPreset(value: SimPreset): number {
  if (!isIntensityAdjustablePreset(value)) return DEFAULT_NON_ADJUSTABLE_INTENSITY
  return DEFAULT_INTENSITY_BY_PRESET[value]
}

function getDefaultTunnelRadiusForPreset(value: SimPreset): number {
  if (value === "tunnel-vision-mouse") return DEFAULT_TUNNEL_RADIUS_BY_PRESET["tunnel-vision-mouse"]
  if (value === "peripheral-blur-mouse") return DEFAULT_TUNNEL_RADIUS_BY_PRESET["peripheral-blur-mouse"]
  return 0.5
}

function resetField(field: ResettableField): void {
  if (field === "intensity") {
    intensity.value = getDefaultIntensityForPreset(preset.value)
    if (isIntensityAdjustablePreset(preset.value)) {
      intensityByPreset.value[preset.value] = intensity.value
    }
  }
  if (field === "tunnelRadius") tunnelRadius.value = getDefaultTunnelRadiusForPreset(preset.value)
  if (field === "glareStrength") glareStrength.value = DEFAULT_GLARE_STRENGTH
  if (field === "floaterDensity") floaterDensity.value = DEFAULT_FLOATER_DENSITY
  if (field === "floaterSpeed") floaterSpeed.value = DEFAULT_FLOATER_SPEED
  if (field === "floaterOpacity") floaterOpacity.value = DEFAULT_FLOATER_OPACITY
}

watch(
  () => props.initialOptions,
  (options) => {
    if (!options) return
    isHydrating.value = true
    preset.value = options.preset
    intensityByPreset.value = {
      ...intensityByPreset.value,
      ...(options.intensityByPreset ?? {}),
    }
    intensity.value = isIntensityAdjustablePreset(options.preset)
      ? (intensityByPreset.value[options.preset] ?? getDefaultIntensityForPreset(options.preset))
      : (options.intensity ?? getDefaultIntensityForPreset(options.preset))
    tunnelRadius.value = options.tunnelRadius ?? getDefaultTunnelRadiusForPreset(options.preset)
    glareStrength.value = options.glareStrength ?? DEFAULT_GLARE_STRENGTH
    floaterDensity.value = options.floaterDensity ?? DEFAULT_FLOATER_DENSITY
    floaterSpeed.value = options.floaterSpeed ?? DEFAULT_FLOATER_SPEED
    floaterOpacity.value = options.floaterOpacity ?? DEFAULT_FLOATER_OPACITY
    queueMicrotask(() => {
      isHydrating.value = false
    })
  },
  { immediate: true, deep: true },
)

watch(
  preset,
  (nextPreset) => {
    if (isHydrating.value) return
    intensity.value = isIntensityAdjustablePreset(nextPreset)
      ? (intensityByPreset.value[nextPreset] ?? getDefaultIntensityForPreset(nextPreset))
      : getDefaultIntensityForPreset(nextPreset)
  },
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
    if (isIntensityAdjustablePreset(preset.value)) {
      intensityByPreset.value[preset.value] = intensity.value
    }
    emit("update", {
      preset: preset.value,
      intensity: intensity.value,
      intensityByPreset: { ...intensityByPreset.value },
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
      {{ t("visualSim.warningApproximation") }}
    </p>

    <label for="sim-preset" class="form-label small mb-1"
      >{{ t("visualSim.fields.simulationType") }}</label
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

    <template v-if="isIntensityAdjustable">
      <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
        <label for="sim-intensity" class="form-label small mb-0">
          {{ t("visualSim.fields.intensity", { percent: Math.round(intensity * 100) }) }}
        </label>
        <button
          type="button"
          class="btn btn-link btn-sm p-0"
          @click="resetField('intensity')"
        >
          {{ t("common.actions.reset") }}
        </button>
      </div>
      <input
        id="sim-intensity"
        v-model.number="intensity"
        type="range"
        min="0"
        max="1"
        step="0.05"
        class="form-range"
      />
    </template>

    <p v-else class="small text-body-secondary mb-2">
      {{ t("visualSim.nonAdjustableIntensity") }}
    </p>

    <template v-if="isMouseCenterPreset">
      <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
        <label for="sim-tunnel-radius" class="form-label small mb-0">
          {{ t("visualSim.fields.tunnelRadius", { percent: Math.round(tunnelRadius * 100) }) }}
        </label>
        <button
          type="button"
          class="btn btn-link btn-sm p-0"
          @click="resetField('tunnelRadius')"
        >
          {{ t("common.actions.reset") }}
        </button>
      </div>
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
      <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
        <label for="sim-glare-strength" class="form-label small mb-0">
          {{ t("visualSim.fields.glareStrength", { percent: Math.round(glareStrength * 100) }) }}
        </label>
        <button
          type="button"
          class="btn btn-link btn-sm p-0"
          @click="resetField('glareStrength')"
        >
          {{ t("common.actions.reset") }}
        </button>
      </div>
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
      <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
        <label for="sim-floater-density" class="form-label small mb-0">
          {{ t("visualSim.fields.floaterDensity", { percent: Math.round(floaterDensity * 100) }) }}
        </label>
        <button
          type="button"
          class="btn btn-link btn-sm p-0"
          @click="resetField('floaterDensity')"
        >
          {{ t("common.actions.reset") }}
        </button>
      </div>
      <input
        id="sim-floater-density"
        v-model.number="floaterDensity"
        type="range"
        min="0"
        max="1"
        step="0.05"
        class="form-range"
      />

      <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
        <label for="sim-floater-speed" class="form-label small mb-0">
          {{ t("visualSim.fields.floaterSpeed", { percent: Math.round(floaterSpeed * 100) }) }}
        </label>
        <button
          type="button"
          class="btn btn-link btn-sm p-0"
          @click="resetField('floaterSpeed')"
        >
          {{ t("common.actions.reset") }}
        </button>
      </div>
      <input
        id="sim-floater-speed"
        v-model.number="floaterSpeed"
        type="range"
        min="0"
        max="1"
        step="0.05"
        class="form-range"
      />

      <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
        <label for="sim-floater-opacity" class="form-label small mb-0">
          {{ t("visualSim.fields.floaterOpacity", { percent: Math.round(floaterOpacity * 100) }) }}
        </label>
        <button
          type="button"
          class="btn btn-link btn-sm p-0"
          @click="resetField('floaterOpacity')"
        >
          {{ t("common.actions.reset") }}
        </button>
      </div>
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
