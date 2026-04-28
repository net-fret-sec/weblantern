import type { AuditTool } from '../../shared/types'
import { setActive } from '../registry'

// ─── Presets ─────────────────────────────────────────────────────────────────

export type SimPreset =
  | 'none'
  | 'grayscale'
  | 'low-contrast'
  | 'blur'
  | 'tunnel-vision'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'

export interface VisualSimOptions {
  preset: SimPreset
  intensity?: number // 0–1, défaut 1
}

const STYLE_ID = 'a11y-visual-sim-style'
const SVG_FILTER_ID = 'a11y-visual-sim-filters'

// Matrices de simulation daltonisme (LMS-based, approche Brettel / Viénot)
const COLOR_MATRICES: Record<string, string> = {
  protanopia:
    '0.567, 0.433, 0,     0, 0 ' +
    '0.558, 0.442, 0,     0, 0 ' +
    '0,     0.242, 0.758, 0, 0 ' +
    '0,     0,     0,     1, 0',
  deuteranopia:
    '0.625, 0.375, 0,   0, 0 ' +
    '0.7,   0.3,   0,   0, 0 ' +
    '0,     0.3,   0.7, 0, 0 ' +
    '0,     0,     0,   1, 0',
  tritanopia:
    '0.95, 0.05,  0,     0, 0 ' +
    '0,    0.433, 0.567, 0, 0 ' +
    '0,    0.475, 0.525, 0, 0 ' +
    '0,    0,     0,     1, 0',
}

function injectSVGFilters(): void {
  if (document.getElementById(SVG_FILTER_ID)) return

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.id = SVG_FILTER_ID
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'

  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs')

  for (const [name, matrix] of Object.entries(COLOR_MATRICES)) {
    const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter')
    filter.id = `a11y-sim-${name}`
    const cm = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'feColorMatrix',
    )
    cm.setAttribute('type', 'matrix')
    cm.setAttribute('values', matrix)
    filter.appendChild(cm)
    defs.appendChild(filter)
  }

  svg.appendChild(defs)
  document.body.insertBefore(svg, document.body.firstChild)
}

function buildCSSFilter(preset: SimPreset, intensity: number): string {
  const i = intensity
  switch (preset) {
    case 'grayscale':
      return `grayscale(${i})`
    case 'low-contrast':
      return `contrast(${0.3 + 0.7 * (1 - i)}) brightness(${1 + 0.2 * i})`
    case 'blur':
      return `blur(${i * 3}px)`
    case 'tunnel-vision':
      // Le tunnel est géré via un overlay séparé, pas filter CSS
      return ''
    case 'protanopia':
      return `url(#a11y-sim-protanopia)`
    case 'deuteranopia':
      return `url(#a11y-sim-deuteranopia)`
    case 'tritanopia':
      return `url(#a11y-sim-tritanopia)`
    default:
      return ''
  }
}

const TUNNEL_OVERLAY_ID = 'a11y-tunnel-overlay'

function applyTunnelVision(intensity: number): void {
  removeTunnelVision()
  const overlay = document.createElement('div')
  overlay.id = TUNNEL_OVERLAY_ID
  overlay.setAttribute('aria-hidden', 'true')
  const radius = 50 - intensity * 35 // 50% → 15% selon intensité
  overlay.style.cssText = `
    position: fixed;
    inset: 0;
    z-index: 2147483646;
    pointer-events: none;
    background: radial-gradient(
      circle at center,
      transparent ${radius}%,
      rgba(0,0,0,.95) ${radius + 20}%
    );
  `
  document.body.appendChild(overlay)
}

function removeTunnelVision(): void {
  document.getElementById(TUNNEL_OVERLAY_ID)?.remove()
}

function applyPreset(preset: SimPreset, intensity: number): void {
  removePreset()

  if (preset === 'none') return

  if (['protanopia', 'deuteranopia', 'tritanopia'].includes(preset)) {
    injectSVGFilters()
  }

  if (preset === 'tunnel-vision') {
    applyTunnelVision(intensity)
    return
  }

  const cssFilter = buildCSSFilter(preset, intensity)
  if (!cssFilter) return

  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `html { filter: ${cssFilter} !important; }`
  document.head.appendChild(style)
}

function removePreset(): void {
  document.getElementById(STYLE_ID)?.remove()
  removeTunnelVision()
}

// ─── Outil ───────────────────────────────────────────────────────────────────

let currentPreset: SimPreset = 'none'
let currentIntensity = 1

export const visualSimTool: AuditTool = {
  id: 'visual-sim',
  label: 'Simulation visuelle',
  description:
    'Simule des problèmes visuels (daltonisme, faible contraste, flou, vision tunnel). Approximations pédagogiques — non représentatives d\'expériences médicales individuelles.',

  async activate(): Promise<void> {
    setActive('visual-sim', true)
    applyPreset(currentPreset, currentIntensity)
  },

  async deactivate(): Promise<void> {
    setActive('visual-sim', false)
    removePreset()
  },

  async update(options: unknown): Promise<void> {
    const { preset, intensity } = options as VisualSimOptions
    currentPreset = preset
    currentIntensity = intensity ?? 1
    applyPreset(currentPreset, currentIntensity)
  },

  getState(): Record<string, unknown> {
    return {
      preset: currentPreset,
      intensity: currentIntensity,
    }
  },
}
