<script lang="ts" setup>
import { useI18n } from "vue-i18n"
import type { AnalysisResult } from "../../../shared/types"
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

function formatAlpha(alpha: number): string {
  return alpha.toFixed(2)
}

function formatRatio(ratio: number): string {
  return ratio.toFixed(2)
}

function aaThreshold(result: AnalysisResult): number {
  if (!result.contrast) return 4.5
  return result.contrast.isLargeText ? 3 : 4.5
}

function aaaThreshold(): number {
  return 7
}

function clampRatio(ratio: number): number {
  if (ratio < 1) return 1
  if (ratio > 21) return 21
  return ratio
}

function scalePosition(ratio: number): number {
  const clamped = clampRatio(ratio)
  return (Math.log(clamped) / Math.log(21)) * 100
}

function segmentStyle(left: number, right: number): Record<string, string> {
  return {
    left: `${left}%`,
    width: `${Math.max(0, right - left)}%`,
  }
}

function markerStyle(position: number): Record<string, string> {
  return { left: `${position}%` }
}

function hasTransparency(result: AnalysisResult): boolean {
  if (!result.contrast) return false
  return result.contrast.foregroundAlpha < 1 || result.contrast.backgroundAlpha < 1
}

function usesEstimatedRatio(result: AnalysisResult): boolean {
  return Boolean(result.contrast?.usesAlphaCompositing)
}

function formatShare(percentage: number): string {
  return `${percentage.toFixed(1)}%`
}

function paletteBarStyle(percentage: number): Record<string, string> {
  return {
    width: `${Math.max(4, Math.min(100, percentage))}%`,
  }
}

function isComplex(result: AnalysisResult): boolean {
  return result.renderedPalette?.complexity === 'complex'
}

function paletteHeading(result: AnalysisResult): string {
  if (!result.renderedPalette) return ''
  return isComplex(result)
    ? t('contrastResults.palette.adaptive', { count: result.renderedPalette.selectedCount })
    : t('contrastResults.palette.simplified')
}

function activePalette(result: AnalysisResult) {
  if (!result.renderedPalette) return []
  return isComplex(result)
    ? result.renderedPalette.adaptive
    : result.renderedPalette.simplified
}

function debugLine(result: AnalysisResult): string {
  const debug = result.renderedPalette?.debug
  if (!debug) return t('contrastResults.debugUnavailable')
  return t('contrastResults.debugLine', {
    err2: debug.twoColorError.toFixed(3),
    errK: debug.selectedError.toFixed(3),
    gain: debug.improvement.toFixed(3),
    noise: debug.minorColorShare.toFixed(1),
    force2: debug.forcedSimplified ? t('common.words.yes') : t('common.words.no'),
    mask: debug.usedTextMask ? t('common.words.yes') : t('common.words.no'),
    coverage: debug.maskCoverage?.toFixed(1) ?? '0.0',
  })
}

function hasMatchingDetails(result: AnalysisResult): boolean {
  if (!result.contrast) return false
  return Boolean(
    result.contrast.declaredColors ||
    result.contrast.expectedColors ||
    result.contrast.matchedColors?.palette ||
    result.contrast.matchedColors?.local ||
    result.contrast.matchConfidence,
  )
}

function formatConfidence(score: number): string {
  return `${Math.round(score * 100)}%`
}

function confidenceBadgeClass(label: 'faible' | 'moyenne' | 'elevee'): string {
  if (label === 'elevee') return 'text-bg-success'
  if (label === 'moyenne') return 'text-bg-warning'
  return 'text-bg-secondary'
}

function confidenceLabel(label: 'faible' | 'moyenne' | 'elevee'): string {
  if (label === 'elevee') return t('contrastResults.confidence.high')
  if (label === 'moyenne') return t('contrastResults.confidence.medium')
  return t('contrastResults.confidence.low')
}

function formatDistance(distance: number | undefined): string {
  if (typeof distance !== 'number') return t('contrastResults.na')
  return `${Math.round(distance * 100)}%`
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
      class="border rounded px-2 py-1 mb-1 small"
    >
      <div v-if="result.preview?.dataUrl" class="mt-1">
        <img
          class="contrast-preview"
          :src="result.preview.dataUrl"
          :alt="t('contrastResults.alt.elementPreview', { selector: result.element?.selector ?? '' })"
          loading="lazy"
        />
      </div>

      <div v-if="result.analysisPreview?.dataUrl" class="mt-1">
        <div class="text-body-secondary" style="font-size: 0.75rem">{{ t("contrastResults.analysisImage") }}</div>
        <img
          class="contrast-preview"
          :src="result.analysisPreview.dataUrl"
          :alt="t('contrastResults.alt.analysisZone', { selector: result.element?.selector ?? '' })"
          loading="lazy"
        />
      </div>

      <div v-if="result.maskedAnalysisPreview?.dataUrl" class="mt-1">
        <div class="text-body-secondary" style="font-size: 0.75rem">{{ t("contrastResults.backgroundOnlyImage") }}</div>
        <img
          class="contrast-preview"
          :src="result.maskedAnalysisPreview.dataUrl"
          :alt="t('contrastResults.alt.maskedAnalysisZone', { selector: result.element?.selector ?? '' })"
          loading="lazy"
        />
      </div>

      <span :class="typeClass[result.type]" class="fw-semibold me-1">
        [{{ typeLabel(result.type) }}]
      </span>
      {{ result.message }}

      <div v-if="result.renderedPalette && activePalette(result).length" class="rendered-palette mt-2">
        <div class="text-body-secondary mb-1" style="font-size: 0.75rem">
          {{ paletteHeading(result) }}
          <span class="ms-1 rendered-palette-meta">
            {{ t("contrastResults.errorShort") }} {{ result.renderedPalette.normalizedError.toFixed(3) }}
          </span>
        </div>

        <div
          v-if="isComplex(result)"
          class="text-body-secondary mb-1"
          style="font-size: 0.75rem"
        >
          {{ t("contrastResults.twoColorReference") }}: {{ result.renderedPalette.simplified.map((sample) => sample.hex).join(' / ') }}
        </div>

        <div
          v-if="showDebug"
          class="text-body-secondary mb-1 rendered-debug-line"
        >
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
              :aria-label="t('contrastResults.renderedColor', { rgb: sample.rgb })"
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

      <div v-if="result.contrast" class="mt-1 d-flex align-items-center gap-2 flex-wrap">
        <div class="d-flex align-items-center gap-1">
          <span
            class="contrast-swatch"
            :style="{ backgroundColor: result.contrast.foreground }"
            :title="t('contrastResults.textColor')"
            :aria-label="t('contrastResults.textColor')"
          />
          <span class="text-body-secondary">{{ t("contrastResults.text") }}</span>
        </div>

        <div class="d-flex align-items-center gap-1">
          <span
            class="contrast-swatch"
            :style="{ backgroundColor: result.contrast.background }"
            :title="t('contrastResults.backgroundColor')"
            :aria-label="t('contrastResults.backgroundColor')"
          />
          <span class="text-body-secondary">{{ t("contrastResults.background") }}</span>
        </div>

        <span
          v-if="result.contrast.isLargeText"
          class="badge rounded-pill text-bg-info"
        >
          {{ t("contrastResults.largeText") }}
        </span>

        <span
          v-if="hasTransparency(result)"
          class="badge rounded-pill text-bg-warning"
        >
          {{ t("contrastResults.alphaLessThanOne", {
            foreground: formatAlpha(result.contrast.foregroundAlpha),
            background: formatAlpha(result.contrast.backgroundAlpha),
          }) }}
        </span>

        <span
          v-if="usesEstimatedRatio(result)"
          class="badge rounded-pill text-bg-secondary"
        >
          {{ t("contrastResults.estimatedRatio") }}
        </span>

        <div class="contrast-scale-wrap w-100 mt-1">
          <div class="contrast-scale" role="img" :aria-label="t('contrastResults.scaleAria', {
            ratio: formatRatio(result.contrast.ratio),
            aa: aaThreshold(result),
            aaa: aaaThreshold(),
          })">
            <div
              class="contrast-segment contrast-segment-fail"
              :style="segmentStyle(0, scalePosition(aaThreshold(result)))"
            />
            <div
              class="contrast-segment contrast-segment-aa"
              :style="segmentStyle(scalePosition(aaThreshold(result)), scalePosition(aaaThreshold()))"
            />
            <div
              class="contrast-segment contrast-segment-aaa"
              :style="segmentStyle(scalePosition(aaaThreshold()), 100)"
            />

            <span
              class="contrast-threshold contrast-threshold-aa"
              :style="markerStyle(scalePosition(aaThreshold(result)))"
              aria-hidden="true"
            />
            <span
              class="contrast-threshold contrast-threshold-aaa"
              :style="markerStyle(scalePosition(aaaThreshold()))"
              aria-hidden="true"
            />
            <span
              class="contrast-pointer"
              :style="markerStyle(scalePosition(result.contrast.ratio))"
              aria-hidden="true"
            />
          </div>

          <div class="contrast-scale-legend text-body-secondary mt-1">
            <span>AA {{ aaThreshold(result) }}:1</span>
            <span>AAA {{ aaaThreshold() }}:1</span>
            <span>{{ t("contrastResults.ratio") }} {{ formatRatio(result.contrast.ratio) }}:1</span>
          </div>
          <div
            v-if="typeof result.contrast.ratioRaw === 'number'"
            class="text-body-secondary mt-1"
            style="font-size: 0.75rem"
          >
            {{ t("contrastResults.rawRatio") }}: {{ formatRatio(result.contrast.ratioRaw) }}:1
          </div>
        </div>

        <div
          v-if="result.contrast.matchConfidence"
          class="w-100 mt-1 d-flex align-items-center gap-2 flex-wrap"
        >
          <span
            class="badge rounded-pill"
            :class="confidenceBadgeClass(result.contrast.matchConfidence.label)"
          >
            {{ t("contrastResults.confidence.label") }} {{ confidenceLabel(result.contrast.matchConfidence.label) }}
            ({{ formatConfidence(result.contrast.matchConfidence.score) }})
          </span>

          <span
            v-if="typeof result.contrast.matchConfidence.ratioDelta === 'number'"
            class="text-body-secondary"
            style="font-size: 0.75rem"
          >
            {{ t("contrastResults.expectedMatchedDelta") }}: {{ formatRatio(result.contrast.matchConfidence.ratioDelta) }}
          </span>
        </div>

        <details
          v-if="hasMatchingDetails(result)"
          class="match-details w-100 mt-1"
        >
          <summary>{{ t("contrastResults.matchingDetails") }}</summary>
          <div class="match-grid mt-1">
            <div>
              <div class="match-title">{{ t("contrastResults.sections.declaredDom") }}</div>
              <div class="d-flex align-items-center gap-1">
                <span class="contrast-swatch" :style="{ backgroundColor: result.contrast.declaredColors?.foreground ?? result.contrast.foreground }" />
                <span>{{ result.contrast.declaredColors?.foreground ?? result.contrast.foreground }}</span>
              </div>
              <div
                v-for="(layer, layerIndex) in (result.contrast.declaredColors?.backgroundLayers ?? [])"
                :key="`${i}-declared-layer-${layerIndex}`"
                class="d-flex align-items-center gap-1 text-body-secondary"
              >
                <span class="contrast-swatch" :style="{ backgroundColor: layer }" />
                <span>{{ t("contrastResults.backgroundLayer", { index: layerIndex + 1 }) }}: {{ layer }}</span>
              </div>
            </div>

            <div>
              <div class="match-title">{{ t("contrastResults.sections.expectedAlpha") }}</div>
              <div class="d-flex align-items-center gap-1">
                <span class="contrast-swatch" :style="{ backgroundColor: result.contrast.expectedColors?.foreground ?? result.contrast.foreground }" />
                <span>{{ t("contrastResults.text") }}: {{ result.contrast.expectedColors?.foreground ?? result.contrast.foreground }}</span>
              </div>
              <div class="d-flex align-items-center gap-1 text-body-secondary">
                <span class="contrast-swatch" :style="{ backgroundColor: result.contrast.expectedColors?.background ?? result.contrast.background }" />
                <span>{{ t("contrastResults.background") }}: {{ result.contrast.expectedColors?.background ?? result.contrast.background }}</span>
              </div>
            </div>

            <div>
              <div class="match-title">{{ t("contrastResults.sections.paletteMatch") }}</div>
              <div v-if="result.contrast.matchedColors?.palette" class="d-flex flex-column gap-1">
                <div class="d-flex align-items-center gap-1">
                  <span class="contrast-swatch" :style="{ backgroundColor: result.contrast.matchedColors.palette.foreground }" />
                  <span>{{ t("contrastResults.text") }}: {{ result.contrast.matchedColors.palette.foreground }}</span>
                </div>
                <div class="d-flex align-items-center gap-1 text-body-secondary">
                  <span class="contrast-swatch" :style="{ backgroundColor: result.contrast.matchedColors.palette.background }" />
                  <span>{{ t("contrastResults.background") }}: {{ result.contrast.matchedColors.palette.background }}</span>
                </div>
                <div class="text-body-secondary" style="font-size: 0.75rem">
                  {{ t("contrastResults.distance") }}: {{ formatDistance(result.contrast.matchedColors.palette.distance) }}
                  <span v-if="typeof result.contrast.matchedColors.palette.ratio === 'number'">
                    | {{ t("contrastResults.ratio") }}: {{ formatRatio(result.contrast.matchedColors.palette.ratio) }}:1
                  </span>
                </div>
              </div>
              <div v-else class="text-body-secondary" style="font-size: 0.75rem">{{ t("contrastResults.noPaletteMatch") }}</div>
            </div>

            <div>
              <div class="match-title">{{ t("contrastResults.sections.localMatch") }}</div>
              <div v-if="result.contrast.matchedColors?.local" class="d-flex flex-column gap-1">
                <div class="d-flex align-items-center gap-1">
                  <span class="contrast-swatch" :style="{ backgroundColor: result.contrast.matchedColors.local.foreground }" />
                  <span>{{ t("contrastResults.text") }}: {{ result.contrast.matchedColors.local.foreground }}</span>
                </div>
                <div class="d-flex align-items-center gap-1 text-body-secondary">
                  <span class="contrast-swatch" :style="{ backgroundColor: result.contrast.matchedColors.local.background }" />
                  <span>{{ t("contrastResults.background") }}: {{ result.contrast.matchedColors.local.background }}</span>
                </div>
                <div class="text-body-secondary" style="font-size: 0.75rem">
                  {{ t("contrastResults.distance") }}: {{ formatDistance(result.contrast.matchedColors.local.distance) }}
                  <span v-if="typeof result.contrast.matchedColors.local.ratio === 'number'">
                    | {{ t("contrastResults.ratio") }}: {{ formatRatio(result.contrast.matchedColors.local.ratio) }}:1
                  </span>
                </div>
              </div>
              <div v-else class="text-body-secondary" style="font-size: 0.75rem">{{ t("contrastResults.noLocalMatch") }}</div>
            </div>
          </div>
        </details>
      </div>

      <div
        v-if="result.element"
        class="text-body-secondary mt-1"
        style="font-size: 0.75rem"
      >
        {{ result.element.selector }}
      </div>
    </div>
  </section>
</template>

<style scoped>
.contrast-swatch {
  width: 0.85rem;
  height: 0.85rem;
  border: 1px solid rgba(0, 0, 0, 0.25);
  border-radius: 0.2rem;
  background-image:
    linear-gradient(45deg, rgba(0, 0, 0, 0.08) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(0, 0, 0, 0.08) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(0, 0, 0, 0.08) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(0, 0, 0, 0.08) 75%);
  background-size: 0.4rem 0.4rem;
  background-position: 0 0, 0 0.2rem, 0.2rem -0.2rem, -0.2rem 0;
  display: inline-block;
}

.contrast-scale-wrap {
  min-width: 16rem;
}

.contrast-scale {
  position: relative;
  height: 0.9rem;
  border: 1px solid rgba(0, 0, 0, 0.28);
  border-radius: 999px;
  overflow: visible;
  background: #fff;
}

.contrast-segment {
  position: absolute;
  top: 0;
  bottom: 0;
}

.contrast-segment-fail {
  background: #f05d5e;
}

.contrast-segment-aa {
  background: #f4c95d;
}

.contrast-segment-aaa {
  background: #9ad17d;
}

.contrast-threshold {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  transform: translateX(-1px);
  z-index: 2;
}

.contrast-threshold-aa {
  background: rgba(0, 0, 0, 0.55);
}

.contrast-threshold-aaa {
  background: rgba(0, 0, 0, 0.8);
}

.contrast-pointer {
  position: absolute;
  top: -0.95rem;
  width: 0.85rem;
  height: 0.85rem;
  transform: translateX(-50%);
  z-index: 3;
}

.contrast-pointer::before {
  content: "▼";
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  color: #111;
  font-size: 0.95rem;
  line-height: 1;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.75);
}

.contrast-pointer::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 0.62rem;
  transform: translateX(-50%);
  width: 2px;
  height: 0.3rem;
  background: #111;
  border-radius: 1px;
}

.contrast-scale-legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.75rem;
}

.contrast-preview {
  display: block;
  width: auto;
  max-width: 100%;
  max-height: 9.5rem;
  object-fit: contain;
  image-rendering: auto;
  border-radius: 0.35rem;
  border: 1px solid rgba(0, 0, 0, 0.16);
  background:
    linear-gradient(45deg, rgba(0, 0, 0, 0.05) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(0, 0, 0, 0.05) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(0, 0, 0, 0.05) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(0, 0, 0, 0.05) 75%),
    #fff;
  background-size: 0.6rem 0.6rem;
  background-position: 0 0, 0 0.3rem, 0.3rem -0.3rem, -0.3rem 0;
}

.rendered-palette {
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 0.35rem;
  padding: 0.35rem;
  background: rgba(0, 0, 0, 0.015);
}

.rendered-palette-list {
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}

.rendered-palette-row {
  display: grid;
  grid-template-columns: 0.95rem 4.6rem 1fr auto;
  gap: 0.35rem;
  align-items: center;
}

.rendered-swatch {
  width: 0.95rem;
  height: 0.95rem;
  border: 1px solid rgba(0, 0, 0, 0.22);
  border-radius: 0.2rem;
}

.rendered-color-code {
  font-size: 0.75rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  color: rgba(20, 20, 20, 0.8);
}

.rendered-histogram-track {
  height: 0.5rem;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.08);
  overflow: hidden;
}

.rendered-histogram-bar {
  display: block;
  height: 100%;
  border-radius: 999px;
}

.rendered-share {
  font-size: 0.75rem;
  color: rgba(20, 20, 20, 0.75);
  min-width: 2.6rem;
  text-align: right;
}

.rendered-palette-meta {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
}

.rendered-debug-line {
  font-size: 0.75rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
}

.match-details {
  border: 1px solid rgba(0, 0, 0, 0.14);
  border-radius: 0.35rem;
  padding: 0.2rem 0.4rem 0.35rem;
  background: rgba(0, 0, 0, 0.02);
}

.match-details summary {
  cursor: pointer;
  font-size: 0.75rem;
  color: rgba(20, 20, 20, 0.8);
}

.match-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 0.5rem;
}

.match-title {
  font-size: 0.75rem;
  font-weight: 600;
  color: rgba(20, 20, 20, 0.78);
  margin-bottom: 0.2rem;
}
</style>
