<script lang="ts" setup>
import { ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import type {
  TypographyFontFamily,
  TypographyOptions as TypographyToolOptions,
} from "../../../tools/typography/index"

const props = defineProps<{
  initialOptions?: Record<string, unknown>
}>()

const emit = defineEmits<{
  update: [options: TypographyToolOptions]
  action: [action: "analyze-overflows" | "start-element-pick"]
}>()

const { t } = useI18n()

const textScalePercent = ref(100)
const maxWidthCh = ref(65)
const fontFamily = ref<TypographyFontFamily>("default")
const lineHeight = ref(1.5)
const letterSpacingEm = ref(0.12)
const wordSpacingEm = ref(0.16)
const paragraphSpacingEm = ref(2)
const noJustify = ref(false)
const paused = ref(false)
const syncingFromProps = ref(false)

function clamp(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  step?: number,
): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback
  const clamped = Math.max(min, Math.min(max, value))
  if (typeof step !== "number" || step <= 0) return clamped
  const rounded = Math.round(clamped / step) * step
  return Number(rounded.toFixed(2))
}

function hydrateFromInitial(raw: Record<string, unknown> | undefined): void {
  syncingFromProps.value = true

  textScalePercent.value = clamp(raw?.textScalePercent, 100, 100, 200, 25)
  maxWidthCh.value = clamp(raw?.maxWidthCh, 65, 45, 85, 5)

  if (
    raw?.fontFamily === "atkinson" ||
    raw?.fontFamily === "lexend" ||
    raw?.fontFamily === "default"
  ) {
    fontFamily.value = raw.fontFamily
  } else {
    fontFamily.value = "default"
  }

  lineHeight.value = clamp(raw?.lineHeight, 1.5, 1.2, 2.2, 0.05)
  letterSpacingEm.value = clamp(raw?.letterSpacingEm, 0.12, 0, 0.25, 0.01)
  wordSpacingEm.value = clamp(raw?.wordSpacingEm, 0.16, 0, 0.5, 0.01)
  paragraphSpacingEm.value = clamp(raw?.paragraphSpacingEm, 2, 0, 3, 0.1)
  noJustify.value = typeof raw?.noJustify === "boolean" ? raw.noJustify : false
  paused.value = typeof raw?.paused === "boolean" ? raw.paused : false

  syncingFromProps.value = false
}

function emitUpdate(): void {
  if (syncingFromProps.value) return
  emit("update", {
    textScalePercent: textScalePercent.value,
    maxWidthCh: maxWidthCh.value,
    fontFamily: fontFamily.value,
    lineHeight: lineHeight.value,
    letterSpacingEm: letterSpacingEm.value,
    wordSpacingEm: wordSpacingEm.value,
    paragraphSpacingEm: paragraphSpacingEm.value,
    noJustify: noJustify.value,
    paused: paused.value,
  })
}

function analyzeNow(): void {
  emit("action", "analyze-overflows")
}

function pickElement(): void {
  emit("action", "start-element-pick")
}

watch(
  () => props.initialOptions,
  (value) => {
    hydrateFromInitial(value)
  },
  { immediate: true, deep: true },
)

watch(
  [
    textScalePercent,
    maxWidthCh,
    fontFamily,
    lineHeight,
    letterSpacingEm,
    wordSpacingEm,
    paragraphSpacingEm,
    noJustify,
    paused,
  ],
  () => {
    emitUpdate()
  },
)
</script>

<template>
  <div class="typography-options">
    <div class="mb-2">
      <label class="form-label small mb-1" for="typo-font-family">{{ t("typographyOptions.fontFamily.label") }}</label>
      <select id="typo-font-family" v-model="fontFamily" class="form-select form-select-sm">
        <option value="default">{{ t("typographyOptions.fontFamily.default") }}</option>
        <option value="atkinson">{{ t("typographyOptions.fontFamily.atkinson") }}</option>
        <option value="lexend">{{ t("typographyOptions.fontFamily.lexend") }}</option>
      </select>
    </div>

    <div class="mb-2">
      <label class="form-label small mb-1" for="typo-scale-range">
        {{ t("typographyOptions.textScale.label", { value: textScalePercent }) }}
      </label>
      <input
        id="typo-scale-range"
        v-model.number="textScalePercent"
        type="range"
        class="form-range"
        min="100"
        max="200"
        step="25"
      />
    </div>

    <div class="mb-2">
      <label class="form-label small mb-1" for="typo-max-width-range">
        {{ t("typographyOptions.maxWidth.label", { value: maxWidthCh }) }}
      </label>
      <input
        id="typo-max-width-range"
        v-model.number="maxWidthCh"
        type="range"
        class="form-range"
        min="45"
        max="85"
        step="5"
      />
    </div>

    <hr class="my-2" />

    <div class="mb-2">
      <label class="form-label small mb-1" for="typo-line-height-range">
        {{ t("typographyOptions.spacing.lineHeight", { value: lineHeight.toFixed(2) }) }}
      </label>
      <input
        id="typo-line-height-range"
        v-model.number="lineHeight"
        type="range"
        class="form-range"
        min="1.2"
        max="2.2"
        step="0.05"
      />
    </div>

    <div class="mb-2">
      <label class="form-label small mb-1" for="typo-letter-spacing-range">
        {{ t("typographyOptions.spacing.letterSpacing", { value: letterSpacingEm.toFixed(2) }) }}
      </label>
      <input
        id="typo-letter-spacing-range"
        v-model.number="letterSpacingEm"
        type="range"
        class="form-range"
        min="0"
        max="0.25"
        step="0.01"
      />
    </div>

    <div class="mb-2">
      <label class="form-label small mb-1" for="typo-word-spacing-range">
        {{ t("typographyOptions.spacing.wordSpacing", { value: wordSpacingEm.toFixed(2) }) }}
      </label>
      <input
        id="typo-word-spacing-range"
        v-model.number="wordSpacingEm"
        type="range"
        class="form-range"
        min="0"
        max="0.5"
        step="0.01"
      />
    </div>

    <div class="mb-2">
      <label class="form-label small mb-1" for="typo-paragraph-spacing-range">
        {{ t("typographyOptions.spacing.paragraphSpacing", { value: paragraphSpacingEm.toFixed(1) }) }}
      </label>
      <input
        id="typo-paragraph-spacing-range"
        v-model.number="paragraphSpacingEm"
        type="range"
        class="form-range"
        min="0"
        max="3"
        step="0.1"
      />
    </div>

    <div class="form-check mb-1">
      <input id="typo-no-justify" v-model="noJustify" class="form-check-input" type="checkbox" />
      <label for="typo-no-justify" class="form-check-label small">
        {{ t("typographyOptions.noJustify") }}
      </label>
    </div>

    <div class="form-check form-switch mb-2">
      <input id="typo-paused" v-model="paused" class="form-check-input" type="checkbox" />
      <label for="typo-paused" class="form-check-label small">
        {{ t("typographyOptions.pauseTool") }}
      </label>
    </div>

    <div class="d-flex gap-2 flex-wrap mt-2">
      <button class="btn btn-sm btn-outline-primary" type="button" @click="pickElement">
        {{ t("typographyOptions.pickElement") }}
      </button>
      <button class="btn btn-sm btn-outline-secondary" type="button" @click="analyzeNow">
        {{ t("typographyOptions.analyzeNow") }}
      </button>
    </div>
  </div>
</template>
