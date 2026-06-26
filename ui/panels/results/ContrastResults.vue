<script lang="ts" setup>
import { useI18n } from "vue-i18n"
import type { AnalysisResult, ContrastConfidence } from "../../../shared/types"
import { downloadContrastExport } from "../../state/toolExport"

const props = defineProps<{ results: AnalysisResult[] }>()
const showDebug = import.meta.env.DEV
const { t } = useI18n()

function exportJSON(): void {
  void downloadContrastExport(props.results)
}

const typeClass: Record<string, string> = {
  info: "text-success",
  warning: "text-warning",
  error: "text-danger",
  unknown: "text-body-secondary",
}

function typeLabel(type: string): string {
  if (type === "info") return t("contrastResults.type.info")
  if (type === "warning") return t("contrastResults.type.warning")
  if (type === "error") return t("contrastResults.type.error")
  return t("contrastResults.type.unknown")
}

function formatRatio(ratio: number | undefined): string {
  if (typeof ratio !== "number") return t("contrastResults.na")
  return ratio.toFixed(2)
}

function confidenceLabel(confidence: ContrastConfidence): string {
  return t(`contrastResults.confidence.${confidence}`)
}

function confidenceBadgeClass(confidence: ContrastConfidence): string {
  if (confidence === "high") return "text-bg-success"
  if (confidence === "medium") return "text-bg-warning"
  return "text-bg-secondary"
}

function sourceLabel(result: AnalysisResult): string {
  if (result.contrast?.source === "rendered") return t("contrastResults.source.rendered")
  if (result.contrast?.source === "dom-fallback") return t("contrastResults.source.domFallback")
  return t("contrastResults.source.unknown")
}

function formatShare(percentage: number): string {
  return `${percentage.toFixed(1)}%`
}

function paletteBarStyle(percentage: number): Record<string, string> {
  return {
    width: `${Math.max(4, Math.min(100, percentage))}%`,
  }
}

function activePalette(result: AnalysisResult) {
  const palette = result.renderedPalette
  if (!palette) return []
  return palette.complexity === "complex" ? palette.adaptive : palette.simplified
}

function debugLine(result: AnalysisResult): string {
  const debug = result.renderedPalette?.debug
  if (!debug) return t("contrastResults.debugUnavailable")
  return t("contrastResults.debugLine", {
    err2: debug.twoColorError.toFixed(3),
    errK: debug.selectedError.toFixed(3),
    gain: debug.improvement.toFixed(3),
    noise: debug.minorColorShare.toFixed(1),
    force2: debug.forcedSimplified ? t("common.words.yes") : t("common.words.no"),
    mask: debug.usedTextMask ? t("common.words.yes") : t("common.words.no"),
    coverage: debug.maskCoverage?.toFixed(1) ?? "0.0",
  })
}
</script>

<template>
  <section class="mb-3">
    <div class="d-flex align-items-center justify-content-between mb-1">
      <h6 class="mb-0 small fw-semibold">{{ t("contrastResults.title") }}</h6>
      <button
        class="btn btn-outline-secondary btn-sm py-0"
        :disabled="results.length === 0"
        @click="exportJSON"
      >
        {{ t("common.actions.exportJson") }}
      </button>
    </div>

    <div
      v-for="(result, i) in results"
      :key="i"
      class="border rounded px-2 py-2 mb-2 small"
    >
      <div v-if="result.preview?.dataUrl" class="mb-2">
        <img
          class="contrast-preview"
          :src="result.preview.dataUrl"
          :alt="t('contrastResults.alt.elementPreview', { selector: result.element?.selector ?? '' })"
          loading="lazy"
        />
      </div>

      <div>
        <span :class="typeClass[result.type]" class="fw-semibold me-1">
          [{{ typeLabel(result.type) }}]
        </span>
        {{ result.message }}
      </div>

      <div v-if="result.contrast" class="contrast-summary mt-2">
        <div class="contrast-metric">
          <span class="text-body-secondary">{{ t("contrastResults.ratio") }}</span>
          <strong>{{ formatRatio(result.contrast.ratio) }}:1</strong>
        </div>
        <span class="badge text-bg-light border">{{ sourceLabel(result) }}</span>
        <span
          class="badge"
          :class="confidenceBadgeClass(result.contrast.confidence)"
        >
          {{ t("contrastResults.confidence.label") }} {{ confidenceLabel(result.contrast.confidence) }}
        </span>
        <span v-if="result.contrast.level" class="badge text-bg-light border">
          {{ result.contrast.level }}
        </span>
      </div>

      <div v-if="result.contrast" class="mt-2 d-flex align-items-center gap-2 flex-wrap">
        <div class="d-flex align-items-center gap-1">
          <span class="contrast-swatch" :style="{ backgroundColor: result.contrast.foreground }" />
          <span class="text-body-secondary">{{ t("contrastResults.text") }}</span>
          <code>{{ result.contrast.foreground }}</code>
        </div>
        <div class="d-flex align-items-center gap-1">
          <span class="contrast-swatch" :style="{ backgroundColor: result.contrast.background }" />
          <span class="text-body-secondary">{{ t("contrastResults.background") }}</span>
          <code>{{ result.contrast.background }}</code>
        </div>
        <span v-if="result.contrast.renderedCoverage" class="text-body-secondary">
          {{ t("contrastResults.coverage") }} {{ result.contrast.renderedCoverage.toFixed(1) }}%
        </span>
      </div>

      <div v-if="result.renderedPalette && activePalette(result).length" class="rendered-palette mt-2">
        <div class="text-body-secondary mb-1" style="font-size: 0.75rem">
          {{ t("contrastResults.palette.rendered") }}
        </div>
        <div v-if="showDebug" class="text-body-secondary mb-1 rendered-debug-line">
          {{ debugLine(result) }}
        </div>
        <div class="rendered-palette-list">
          <div
            v-for="(sample, sampleIndex) in activePalette(result)"
            :key="`${i}-rendered-${sampleIndex}`"
            class="rendered-palette-row"
          >
            <span
              class="rendered-swatch"
              :style="{ backgroundColor: sample.rgb }"
              :title="`${sample.rgb} ${formatShare(sample.percentage)}`"
            />
            <span class="rendered-color-code">{{ sample.hex }}</span>
            <div class="rendered-histogram-track" aria-hidden="true">
              <span
                class="rendered-histogram-bar"
                :style="{ backgroundColor: sample.rgb, ...paletteBarStyle(sample.percentage) }"
              />
            </div>
            <span class="rendered-share">{{ formatShare(sample.percentage) }}</span>
          </div>
        </div>
      </div>

      <details v-if="result.contrast?.declaredColors" class="mt-2">
        <summary>{{ t("contrastResults.details") }}</summary>
        <div class="contrast-details mt-1">
          <div>
            <span class="text-body-secondary">{{ t("contrastResults.source.domFallback") }}</span>
            <div>{{ t("contrastResults.text") }}: {{ result.contrast.declaredColors.foreground }}</div>
            <div
              v-for="(layer, layerIndex) in result.contrast.declaredColors.backgroundLayers"
              :key="`${i}-layer-${layerIndex}`"
            >
              {{ t("contrastResults.backgroundLayer", { index: layerIndex + 1 }) }}: {{ layer }}
            </div>
          </div>
          <div v-if="result.contrast.notes?.length">
            <span class="text-body-secondary">{{ t("contrastResults.notes") }}</span>
            <div>{{ result.contrast.notes.join(", ") }}</div>
          </div>
        </div>
      </details>

      <div v-if="result.analysisPreview?.dataUrl || result.maskedPreview?.dataUrl" class="mt-2 d-flex gap-2 flex-wrap">
        <img
          v-if="result.analysisPreview?.dataUrl"
          class="contrast-preview contrast-preview-small"
          :src="result.analysisPreview.dataUrl"
          :alt="t('contrastResults.alt.analysisZone', { selector: result.element?.selector ?? '' })"
          loading="lazy"
        />
        <img
          v-if="result.maskedPreview?.dataUrl"
          class="contrast-preview contrast-preview-small"
          :src="result.maskedPreview.dataUrl"
          :alt="t('contrastResults.alt.maskedAnalysisZone', { selector: result.element?.selector ?? '' })"
          loading="lazy"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.contrast-summary {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.contrast-metric {
  display: inline-flex;
  gap: 0.35rem;
  align-items: baseline;
}

.contrast-swatch,
.rendered-swatch {
  width: 1rem;
  height: 1rem;
  display: inline-block;
  border: 1px solid rgba(0, 0, 0, 0.25);
  border-radius: 0.2rem;
}

.contrast-preview {
  max-width: 100%;
  height: auto;
  border: 1px solid rgba(0, 0, 0, 0.16);
  border-radius: 0.35rem;
}

.contrast-preview-small {
  max-width: 12rem;
}

.rendered-palette-list {
  display: grid;
  gap: 0.25rem;
}

.rendered-palette-row {
  display: grid;
  grid-template-columns: auto 4.5rem minmax(4rem, 1fr) 3.5rem;
  gap: 0.35rem;
  align-items: center;
}

.rendered-histogram-track {
  height: 0.45rem;
  background: rgba(0, 0, 0, 0.08);
  border-radius: 999px;
  overflow: hidden;
}

.rendered-histogram-bar {
  display: block;
  height: 100%;
}

.rendered-debug-line,
.contrast-details {
  font-size: 0.75rem;
}
</style>
