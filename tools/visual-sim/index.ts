import type { ToolModule } from '../../shared/types'
import { setActive } from '../registry'
import { sendEventToUI } from '../../shared/messages'
import {
  hydrateRuntimeLocaleFromStorage,
  setRuntimeLocale,
  tRuntime,
  type AppLocale,
} from '../../shared/i18n/runtime'

// ─── Presets ─────────────────────────────────────────────────────────────────

export type SimPreset =
  | 'none'
  | 'grayscale'
  | 'low-contrast'
  | 'blur'
  | 'tunnel-vision-mouse'
  | 'peripheral-blur-mouse'
  | 'glare'
  | 'floaters'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'

export type IntensityAdjustableSimPreset =
  | 'grayscale'
  | 'low-contrast'
  | 'blur'
  | 'tunnel-vision-mouse'
  | 'peripheral-blur-mouse'
  | 'glare'
  | 'floaters'

export type VisualSimIntensityByPreset = Record<IntensityAdjustableSimPreset, number>

const DEFAULT_INTENSITY_BY_PRESET: VisualSimIntensityByPreset = {
  grayscale: 0.7,
  'low-contrast': 0.55,
  blur: 0.45,
  'tunnel-vision-mouse': 0.6,
  'peripheral-blur-mouse': 0.55,
  glare: 0.5,
  floaters: 0.5,
}

export interface VisualSimOptions {
  preset: SimPreset
  intensity?: number // 0–1, défaut 1
  intensityByPreset?: Partial<VisualSimIntensityByPreset>
  tunnelRadius?: number // 0–1, ouverture du tunnel
  glareStrength?: number // 0–1, voile d'éblouissement
  floaterDensity?: number // 0–1, nombre de floaters
  floaterSpeed?: number // 0–1, vitesse d'animation
  floaterOpacity?: number // 0–1, opacité des floaters
}

interface ResolvedVisualSimOptions {
  preset: SimPreset
  intensity: number
  intensityByPreset: VisualSimIntensityByPreset
  tunnelRadius: number
  glareStrength: number
  floaterDensity: number
  floaterSpeed: number
  floaterOpacity: number
}

const STYLE_ID = 'a11y-visual-sim-style'
const SVG_FILTER_ID = 'a11y-visual-sim-filters'
const FLOATER_STYLE_ID = 'a11y-floater-style'
const TUNNEL_MOUSE_OVERLAY_ID = 'a11y-tunnel-mouse-overlay'
const PERIPHERAL_BLUR_MOUSE_OVERLAY_ID = 'a11y-peripheral-blur-mouse-overlay'
const GLARE_OVERLAY_ID = 'a11y-glare-overlay'
const FLOATERS_OVERLAY_ID = 'a11y-floaters-overlay'

const MAX_OVERLAY_Z = '2147483646'

let tunnelMouseMoveListener: ((event: MouseEvent) => void) | null = null
let tunnelMouseRAF = 0
let tunnelMouseX = 0
let tunnelMouseY = 0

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

function clamp01(value: number | undefined, fallback: number): number {
  const resolved = Number.isFinite(value) ? (value as number) : fallback
  return Math.min(1, Math.max(0, resolved))
}

function isIntensityAdjustablePreset(
  preset: SimPreset,
): preset is IntensityAdjustableSimPreset {
  return (
    preset === 'grayscale' ||
    preset === 'low-contrast' ||
    preset === 'blur' ||
    preset === 'tunnel-vision-mouse' ||
    preset === 'peripheral-blur-mouse' ||
    preset === 'glare' ||
    preset === 'floaters'
  )
}

function normalizeIntensityByPreset(
  map: Partial<VisualSimIntensityByPreset> | undefined,
  fallback: VisualSimIntensityByPreset,
): VisualSimIntensityByPreset {
  const normalized: VisualSimIntensityByPreset = { ...fallback }
  if (!map) return normalized

  for (const preset of Object.keys(DEFAULT_INTENSITY_BY_PRESET) as IntensityAdjustableSimPreset[]) {
    const value = map[preset]
    if (typeof value === 'number' && Number.isFinite(value)) {
      normalized[preset] = clamp01(value, fallback[preset])
    }
  }

  return normalized
}

function normalizeOptions(
  options: VisualSimOptions,
  fallbackIntensityByPreset: VisualSimIntensityByPreset,
): ResolvedVisualSimOptions {
  const preset = options.preset
  const intensityByPreset = normalizeIntensityByPreset(
    options.intensityByPreset,
    fallbackIntensityByPreset,
  )
  const intensityFallback = isIntensityAdjustablePreset(preset)
    ? intensityByPreset[preset]
    : 1
  const intensity = clamp01(options.intensity, intensityFallback)

  if (isIntensityAdjustablePreset(preset)) {
    intensityByPreset[preset] = intensity
  }

  return {
    preset,
    intensity,
    intensityByPreset,
    tunnelRadius: clamp01(options.tunnelRadius, 0.5),
    glareStrength: clamp01(options.glareStrength, 0.65),
    floaterDensity: clamp01(options.floaterDensity, 0.45),
    floaterSpeed: clamp01(options.floaterSpeed, 0.45),
    floaterOpacity: clamp01(options.floaterOpacity, 0.5),
  }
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
    case 'tunnel-vision-mouse':
    case 'peripheral-blur-mouse':
    case 'glare':
    case 'floaters':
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

function computeTunnelRadiusPercent(intensity: number, tunnelRadius: number): number {
  const intensityFactor = 35 * intensity
  const userBias = (0.5 - tunnelRadius) * 30
  return Math.min(65, Math.max(8, 50 - intensityFactor + userBias))
}

function renderMouseTunnelFrame(intensity: number, tunnelRadius: number): void {
  const overlay = document.getElementById(TUNNEL_MOUSE_OVERLAY_ID)
  if (!overlay) return
  const radius = computeTunnelRadiusPercent(intensity, tunnelRadius)
  overlay.setAttribute('style', `
    position: fixed;
    inset: 0;
    z-index: ${MAX_OVERLAY_Z};
    pointer-events: none;
    background: radial-gradient(
      circle at ${tunnelMouseX}px ${tunnelMouseY}px,
      transparent ${radius}%,
      rgba(0, 0, 0, 0.95) ${radius + 20}%
    );
  `)
}

function renderMousePeripheralBlurFrame(intensity: number, tunnelRadius: number): void {
  const overlay = document.getElementById(PERIPHERAL_BLUR_MOUSE_OVERLAY_ID)
  if (!overlay) return
  const clearRadius = computeTunnelRadiusPercent(intensity, tunnelRadius)
  const feather = 14 + (1 - intensity) * 10
  const blurPx = Math.round(4 + intensity * 12)

  overlay.setAttribute('style', `
    position: fixed;
    inset: 0;
    z-index: ${MAX_OVERLAY_Z};
    pointer-events: none;
    background: rgba(255, 255, 255, 0.01);
    backdrop-filter: blur(${blurPx}px);
    -webkit-backdrop-filter: blur(${blurPx}px);
    mask-image: radial-gradient(
      circle at ${tunnelMouseX}px ${tunnelMouseY}px,
      transparent ${clearRadius}%,
      black ${clearRadius + feather}%
    );
    -webkit-mask-image: radial-gradient(
      circle at ${tunnelMouseX}px ${tunnelMouseY}px,
      transparent ${clearRadius}%,
      black ${clearRadius + feather}%
    );
  `)
}

function stopMouseTunnelTracking(): void {
  if (tunnelMouseMoveListener) {
    document.removeEventListener('mousemove', tunnelMouseMoveListener)
    tunnelMouseMoveListener = null
  }
  if (tunnelMouseRAF) {
    cancelAnimationFrame(tunnelMouseRAF)
    tunnelMouseRAF = 0
  }
}

function applyTunnelVisionMouse(intensity: number, tunnelRadius: number): void {
  const overlay = document.createElement('div')
  overlay.id = TUNNEL_MOUSE_OVERLAY_ID
  overlay.setAttribute('aria-hidden', 'true')

  tunnelMouseX = Math.round(window.innerWidth / 2)
  tunnelMouseY = Math.round(window.innerHeight / 2)
  renderMouseTunnelFrame(intensity, tunnelRadius)

  tunnelMouseMoveListener = (event: MouseEvent) => {
    tunnelMouseX = event.clientX
    tunnelMouseY = event.clientY
    if (tunnelMouseRAF) return
    tunnelMouseRAF = requestAnimationFrame(() => {
      tunnelMouseRAF = 0
      renderMouseTunnelFrame(intensity, tunnelRadius)
    })
  }
  document.addEventListener('mousemove', tunnelMouseMoveListener)

  document.body.appendChild(overlay)
  renderMouseTunnelFrame(intensity, tunnelRadius)
}

function applyPeripheralBlurMouse(intensity: number, tunnelRadius: number): void {
  const overlay = document.createElement('div')
  overlay.id = PERIPHERAL_BLUR_MOUSE_OVERLAY_ID
  overlay.setAttribute('aria-hidden', 'true')

  tunnelMouseX = Math.round(window.innerWidth / 2)
  tunnelMouseY = Math.round(window.innerHeight / 2)
  renderMousePeripheralBlurFrame(intensity, tunnelRadius)

  tunnelMouseMoveListener = (event: MouseEvent) => {
    tunnelMouseX = event.clientX
    tunnelMouseY = event.clientY
    if (tunnelMouseRAF) return
    tunnelMouseRAF = requestAnimationFrame(() => {
      tunnelMouseRAF = 0
      renderMousePeripheralBlurFrame(intensity, tunnelRadius)
    })
  }
  document.addEventListener('mousemove', tunnelMouseMoveListener)

  document.body.appendChild(overlay)
  renderMousePeripheralBlurFrame(intensity, tunnelRadius)
}

function applyGlare(intensity: number, glareStrength: number): void {
  const overlay = document.createElement('div')
  overlay.id = GLARE_OVERLAY_ID
  overlay.setAttribute('aria-hidden', 'true')
  const base = Math.min(0.85, 0.12 + intensity * 0.35 + glareStrength * 0.35)
  const hotspot = Math.min(0.95, base + 0.2)
  overlay.style.cssText = `
    position: fixed;
    inset: 0;
    z-index: ${MAX_OVERLAY_Z};
    pointer-events: none;
    mix-blend-mode: screen;
    background:
      radial-gradient(circle at 24% 18%, rgba(255,255,255,${hotspot}) 0%, rgba(255,255,255,0) 36%),
      radial-gradient(circle at 62% 26%, rgba(255,255,255,${base}) 0%, rgba(255,255,255,0) 50%),
      linear-gradient(160deg, rgba(255,255,255,${base * 0.42}) 0%, rgba(255,255,255,${base * 0.2}) 58%, rgba(255,255,255,${base * 0.5}) 100%);
  `
  document.body.appendChild(overlay)
}

function injectFloaterStyle(): void {
  if (document.getElementById(FLOATER_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = FLOATER_STYLE_ID
  style.textContent = `
    @keyframes a11y-floater-drift {
      0% { transform: translate3d(0, 0, 0) rotate(var(--a11y-floater-rot, 0deg)); }
      30% { transform: translate3d(4vw, -3vh, 0) rotate(calc(var(--a11y-floater-rot, 0deg) + 3deg)); }
      60% { transform: translate3d(-3vw, 2vh, 0) rotate(calc(var(--a11y-floater-rot, 0deg) - 2deg)); }
      100% { transform: translate3d(2vw, -1vh, 0) rotate(var(--a11y-floater-rot, 0deg)); }
    }
  `
  document.head.appendChild(style)
}

function getFloaterShapeStyle(index: number, size: number, alpha: number): string {
  const variant = index % 5
  const rotation = ((index * 37) % 180) - 90

  if (variant === 0) {
    // Filament sombre allonge
    return `
      width: ${size * 2.4}px;
      height: ${size * 0.34}px;
      border-radius: 999px;
      background: linear-gradient(90deg, rgba(25,25,25,${alpha * 0.25}) 0%, rgba(30,30,30,${alpha}) 35%, rgba(40,40,40,${alpha * 0.55}) 100%);
      box-shadow: inset 0 0 0 1px rgba(18,18,18,${alpha * 0.45});
      --a11y-floater-rot: ${rotation}deg;
    `
  }

  if (variant === 1) {
    // Anneau vitreux
    return `
      width: ${size * 1.25}px;
      height: ${size * 1.05}px;
      border-radius: 50%;
      background: transparent;
      border: 1px solid rgba(48,48,48,${alpha * 0.85});
      box-shadow: inset 0 0 0 2px rgba(20,20,20,${alpha * 0.12});
      --a11y-floater-rot: ${rotation}deg;
    `
  }

  if (variant === 2) {
    // Amas de micro-points
    const dot = Math.max(2.5, size * 0.22)
    const spread = Math.max(3, size * 0.42)
    return `
      width: ${dot}px;
      height: ${dot}px;
      border-radius: 50%;
      background: rgba(30,30,30,${alpha * 0.95});
      box-shadow:
        ${spread}px ${dot * 0.2}px 0 rgba(30,30,30,${alpha * 0.75}),
        ${-spread * 0.7}px ${dot * 0.7}px 0 rgba(30,30,30,${alpha * 0.7}),
        ${spread * 0.35}px ${-spread * 0.55}px 0 rgba(30,30,30,${alpha * 0.62}),
        ${spread * 0.9}px ${-spread * 0.3}px 0 rgba(30,30,30,${alpha * 0.5});
      --a11y-floater-rot: ${rotation}deg;
    `
  }

  if (variant === 3) {
    // Tache diffuse irreguliere
    return `
      width: ${size * 1.55}px;
      height: ${size * 1.05}px;
      border-radius: 56% 44% 63% 37% / 42% 58% 46% 54%;
      background:
        radial-gradient(circle at 34% 42%, rgba(35,35,35,${alpha}) 0%, rgba(20,20,20,${alpha * 0.68}) 42%, rgba(0,0,0,0) 100%),
        radial-gradient(circle at 68% 58%, rgba(45,45,45,${alpha * 0.46}) 0%, rgba(0,0,0,0) 74%);
      --a11y-floater-rot: ${rotation}deg;
    `
  }

  // Speck discret
  return `
    width: ${size * 0.42}px;
    height: ${size * 0.42}px;
    border-radius: 50%;
    background: radial-gradient(circle at 42% 38%, rgba(28,28,28,${alpha}) 0%, rgba(28,28,28,${alpha * 0.35}) 72%, rgba(0,0,0,0) 100%);
    --a11y-floater-rot: ${rotation}deg;
  `
}

function applyFloaters(
  intensity: number,
  density: number,
  speed: number,
  opacity: number,
): void {
  injectFloaterStyle()
  const overlay = document.createElement('div')
  overlay.id = FLOATERS_OVERLAY_ID
  overlay.setAttribute('aria-hidden', 'true')
  overlay.style.cssText = `
    position: fixed;
    inset: 0;
    z-index: ${MAX_OVERLAY_Z};
    pointer-events: none;
    overflow: hidden;
  `

  const count = 6 + Math.round((density * 18) + (intensity * 8))
  const alphaBase = Math.min(0.55, 0.1 + opacity * 0.45)
  const durationBase = 22 - speed * 14

  for (let index = 0; index < count; index += 1) {
    const floater = document.createElement('div')
    const size = 16 + ((index % 7) * 4) + density * 18
    const top = (index * 41) % 100
    const left = (index * 29) % 100
    const duration = durationBase + (index % 5) * 2
    const delay = (index % 9) * -1.3
    const alpha = Math.max(0.05, alphaBase - ((index % 4) * 0.05))
    const shapeStyle = getFloaterShapeStyle(index, size, alpha)
    const blurStrength = 1 + intensity * 2.2 + ((index % 3) * 0.35)

    floater.style.cssText = `
      position: absolute;
      top: ${top}%;
      left: ${left}%;
      ${shapeStyle}
      filter: blur(${blurStrength}px);
      mix-blend-mode: multiply;
      animation: a11y-floater-drift ${duration}s ease-in-out ${delay}s infinite alternate;
      transform-origin: center;
    `
    overlay.appendChild(floater)
  }

  document.body.appendChild(overlay)
}

function removeTunnelVision(): void {
  document.getElementById(TUNNEL_MOUSE_OVERLAY_ID)?.remove()
  document.getElementById(PERIPHERAL_BLUR_MOUSE_OVERLAY_ID)?.remove()
  stopMouseTunnelTracking()
}

function removeGlare(): void {
  document.getElementById(GLARE_OVERLAY_ID)?.remove()
}

function removeFloaters(): void {
  document.getElementById(FLOATERS_OVERLAY_ID)?.remove()
  document.getElementById(FLOATER_STYLE_ID)?.remove()
}

function removeOverlayEffects(): void {
  removeTunnelVision()
  removeGlare()
  removeFloaters()
}

function applyPreset(options: ResolvedVisualSimOptions): void {
  const { preset, intensity, tunnelRadius, glareStrength, floaterDensity, floaterSpeed, floaterOpacity } = options
  removePreset()

  if (preset === 'none') return

  if (['protanopia', 'deuteranopia', 'tritanopia'].includes(preset)) {
    injectSVGFilters()
  }

  if (preset === 'tunnel-vision-mouse') {
    applyTunnelVisionMouse(intensity, tunnelRadius)
    return
  }

  if (preset === 'peripheral-blur-mouse') {
    applyPeripheralBlurMouse(intensity, tunnelRadius)
    return
  }

  if (preset === 'glare') {
    applyGlare(intensity, glareStrength)
    return
  }

  if (preset === 'floaters') {
    applyFloaters(intensity, floaterDensity, floaterSpeed, floaterOpacity)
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
  removeOverlayEffects()
}

// ─── Outil ───────────────────────────────────────────────────────────────────

let currentPreset: SimPreset = 'none'
let currentIntensityByPreset: VisualSimIntensityByPreset = { ...DEFAULT_INTENSITY_BY_PRESET }
let currentIntensity = 1
let currentTunnelRadius = 0.5
let currentGlareStrength = 0.65
let currentFloaterDensity = 0.45
let currentFloaterSpeed = 0.45
let currentFloaterOpacity = 0.5
let isVisualSimActive = false

function removeEscapeListener(): void {
  document.removeEventListener('keydown', onEscapeKeyDown, true)
}

async function deactivateVisualSim(notifyUI = false): Promise<void> {
  const wasActive = isVisualSimActive
  isVisualSimActive = false
  setActive('visual-sim', false)
  removePreset()
  removeEscapeListener()

  if (notifyUI && wasActive) {
    await sendEventToUI({ type: 'TOOL_STOPPED', toolId: 'visual-sim' }).catch(() => {
      // L'UI n'est peut-être pas ouverte.
    })
  }
}

function onEscapeKeyDown(event: KeyboardEvent): void {
  if (!isVisualSimActive) return
  if (event.key !== 'Escape') return

  event.preventDefault()
  event.stopPropagation()
  void deactivateVisualSim(true)
}

export const visualSimTool: ToolModule = {
  id: 'visual-sim',
  label: tRuntime('tools.visualSim.label'),
  description: tRuntime('tools.visualSim.description'),

  async enable(): Promise<void> {
    await hydrateRuntimeLocaleFromStorage()
    await deactivateVisualSim(false)
    isVisualSimActive = true
    setActive('visual-sim', true)
    applyPreset({
      preset: currentPreset,
      intensity: currentIntensity,
      intensityByPreset: currentIntensityByPreset,
      tunnelRadius: currentTunnelRadius,
      glareStrength: currentGlareStrength,
      floaterDensity: currentFloaterDensity,
      floaterSpeed: currentFloaterSpeed,
      floaterOpacity: currentFloaterOpacity,
    })
    document.addEventListener('keydown', onEscapeKeyDown, true)
  },

  async disable(): Promise<void> {
    await deactivateVisualSim(false)
  },

  async cleanup(): Promise<void> {
    await deactivateVisualSim(false)
  },

  async configure(options: unknown): Promise<void> {
    const raw = options as VisualSimOptions & { uiLocale?: AppLocale }
    if (raw.uiLocale === 'fr' || raw.uiLocale === 'en') {
      setRuntimeLocale(raw.uiLocale)
    }

    const normalized = normalizeOptions(
      raw,
      currentIntensityByPreset,
    )
    currentPreset = normalized.preset
    currentIntensity = normalized.intensity
    currentIntensityByPreset = normalized.intensityByPreset
    currentTunnelRadius = normalized.tunnelRadius
    currentGlareStrength = normalized.glareStrength
    currentFloaterDensity = normalized.floaterDensity
    currentFloaterSpeed = normalized.floaterSpeed
    currentFloaterOpacity = normalized.floaterOpacity
    applyPreset(normalized)
  },

  getSnapshot(): Record<string, unknown> {
    return {
      preset: currentPreset,
      intensity: currentIntensity,
      intensityByPreset: currentIntensityByPreset,
      tunnelRadius: currentTunnelRadius,
      glareStrength: currentGlareStrength,
      floaterDensity: currentFloaterDensity,
      floaterSpeed: currentFloaterSpeed,
      floaterOpacity: currentFloaterOpacity,
    }
  },

  exportResult(): null {
    return null
  },
}
