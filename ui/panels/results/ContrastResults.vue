<script lang="ts" setup>
import type { AnalysisResult } from "../../../shared/types"

defineProps<{ results: AnalysisResult[] }>()
const showDebug = import.meta.env.DEV

const typeClass: Record<string, string> = {
  info: "text-success",
  warning: "text-warning",
  error: "text-danger",
  unknown: "text-body-secondary",
}

const typeLabel: Record<string, string> = {
  info: "OK",
  warning: "Attention",
  error: "Échec",
  unknown: "?",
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
    ? `Palette adaptative (${result.renderedPalette.selectedCount} couleurs)`
    : 'Palette simplifiée (2 couleurs)'
}

function activePalette(result: AnalysisResult) {
  if (!result.renderedPalette) return []
  return isComplex(result)
    ? result.renderedPalette.adaptive
    : result.renderedPalette.simplified
}

function debugLine(result: AnalysisResult): string {
  const debug = result.renderedPalette?.debug
  if (!debug) return 'debug indisponible'
  return `err2=${debug.twoColorError.toFixed(3)} errK=${debug.selectedError.toFixed(3)} gain=${debug.improvement.toFixed(3)} bruit=${debug.minorColorShare.toFixed(1)}% force2=${debug.forcedSimplified ? 'oui' : 'non'} masque=${debug.usedTextMask ? 'oui' : 'non'} cov=${debug.maskCoverage?.toFixed(1) ?? '0.0'}%`
}
</script>

<template>
  <section class="mb-3">
    <h6 class="small fw-semibold mb-1">Inspecteur de contraste</h6>

    <div
      v-for="(result, i) in results"
      :key="i"
      class="border rounded px-2 py-1 mb-1 small"
    >
      <div v-if="result.preview?.dataUrl" class="mt-1">
        <img
          class="contrast-preview"
          :src="result.preview.dataUrl"
          :alt="`Aperçu capturé de l'élément ${result.element?.selector ?? ''}`"
          loading="lazy"
        />
      </div>

      <div v-if="result.analysisPreview?.dataUrl" class="mt-1">
        <div class="text-body-secondary" style="font-size: 0.66rem">Image d'analyse couleurs (crop strict)</div>
        <img
          class="contrast-preview"
          :src="result.analysisPreview.dataUrl"
          :alt="`Zone analysée pour extraction couleurs ${result.element?.selector ?? ''}`"
          loading="lazy"
        />
      </div>

      <div v-if="result.maskedAnalysisPreview?.dataUrl" class="mt-1">
        <div class="text-body-secondary" style="font-size: 0.66rem">Image d'analyse fond seul (texte masqué)</div>
        <img
          class="contrast-preview"
          :src="result.maskedAnalysisPreview.dataUrl"
          :alt="`Zone analysée avec texte masqué ${result.element?.selector ?? ''}`"
          loading="lazy"
        />
      </div>

      <span :class="typeClass[result.type]" class="fw-semibold me-1">
        [{{ typeLabel[result.type] }}]
      </span>
      {{ result.message }}

      <div v-if="result.renderedPalette && activePalette(result).length" class="rendered-palette mt-2">
        <div class="text-body-secondary mb-1" style="font-size: 0.68rem">
          {{ paletteHeading(result) }}
          <span class="ms-1 rendered-palette-meta">
            erreur {{ result.renderedPalette.normalizedError.toFixed(3) }}
          </span>
        </div>

        <div
          v-if="isComplex(result)"
          class="text-body-secondary mb-1"
          style="font-size: 0.66rem"
        >
          Référence 2 couleurs: {{ result.renderedPalette.simplified.map((sample) => sample.hex).join(' / ') }}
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
              :aria-label="`Couleur rendue ${sample.rgb}`"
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
            title="Couleur du texte"
            aria-label="Couleur du texte"
          />
          <span class="text-body-secondary">Texte</span>
        </div>

        <div class="d-flex align-items-center gap-1">
          <span
            class="contrast-swatch"
            :style="{ backgroundColor: result.contrast.background }"
            title="Couleur de fond"
            aria-label="Couleur de fond"
          />
          <span class="text-body-secondary">Fond</span>
        </div>

        <span
          v-if="result.contrast.isLargeText"
          class="badge rounded-pill text-bg-info"
        >
          Texte grand
        </span>

        <span
          v-if="hasTransparency(result)"
          class="badge rounded-pill text-bg-warning"
        >
          Alpha &lt; 1 (texte {{ formatAlpha(result.contrast.foregroundAlpha) }}, fond {{ formatAlpha(result.contrast.backgroundAlpha) }})
        </span>

        <span
          v-if="usesEstimatedRatio(result)"
          class="badge rounded-pill text-bg-secondary"
        >
          Ratio rendu estimé (alpha composité)
        </span>

        <div class="contrast-scale-wrap w-100 mt-1">
          <div class="contrast-scale" role="img" :aria-label="`Échelle de contraste. Ratio ${formatRatio(result.contrast.ratio)}. Seuil AA ${aaThreshold(result)} et AAA ${aaaThreshold()}.`">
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
            <span>Ratio {{ formatRatio(result.contrast.ratio) }}:1</span>
          </div>
          <div
            v-if="typeof result.contrast.ratioRaw === 'number'"
            class="text-body-secondary mt-1"
            style="font-size: 0.68rem"
          >
            Ratio brut (sans composition alpha): {{ formatRatio(result.contrast.ratioRaw) }}:1
          </div>
        </div>
      </div>

      <div
        v-if="result.element"
        class="text-body-secondary mt-1"
        style="font-size: 0.7rem"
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
  font-size: 0.68rem;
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
  font-size: 0.66rem;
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
  font-size: 0.66rem;
  color: rgba(20, 20, 20, 0.75);
  min-width: 2.6rem;
  text-align: right;
}

.rendered-palette-meta {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
}

.rendered-debug-line {
  font-size: 0.62rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
}
</style>
