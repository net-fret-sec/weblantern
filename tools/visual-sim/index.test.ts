import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { visualSimTool } from './index'

const OVERLAY_IDS = [
  'a11y-tunnel-mouse-overlay',
  'a11y-peripheral-blur-mouse-overlay',
  'a11y-glare-overlay',
  'a11y-floaters-overlay',
]

function hasAnyOverlay(): boolean {
  return OVERLAY_IDS.some((id) => document.getElementById(id) != null)
}

async function updateTool(options: Record<string, unknown>): Promise<void> {
  if (!visualSimTool.configure) {
    throw new Error('visualSimTool.configure indisponible')
  }
  await visualSimTool.configure(options)
}

let originalRAF: typeof requestAnimationFrame
let originalCancelRAF: typeof cancelAnimationFrame

describe('visualSimTool complex presets', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML = ''
    originalRAF = window.requestAnimationFrame
    originalCancelRAF = window.cancelAnimationFrame
    window.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      callback(performance.now())
      return 1
    }) as typeof requestAnimationFrame
    window.cancelAnimationFrame = (() => {
      // no-op pour test synchrone
    }) as typeof cancelAnimationFrame
  })

  afterEach(async () => {
    window.requestAnimationFrame = originalRAF
    window.cancelAnimationFrame = originalCancelRAF
    await visualSimTool.disable()
    document.head.innerHTML = ''
    document.body.innerHTML = ''
  })

  it('applique un tunnel qui suit la souris', async () => {
    await updateTool({
      preset: 'tunnel-vision-mouse',
      intensity: 0.8,
      tunnelRadius: 0.35,
    })

    const overlay = document.getElementById('a11y-tunnel-mouse-overlay')
    expect(overlay).not.toBeNull()

    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 160, clientY: 90 }))
    await Promise.resolve()

    expect(overlay?.getAttribute('style')).toContain('circle at 160px 90px')
  })

  it('bascule vers glare en nettoyant les overlays precedents', async () => {
    await updateTool({ preset: 'tunnel-vision-mouse', intensity: 1 })
    expect(document.getElementById('a11y-tunnel-mouse-overlay')).not.toBeNull()

    await updateTool({ preset: 'glare', intensity: 0.6, glareStrength: 0.8 })

    expect(document.getElementById('a11y-tunnel-mouse-overlay')).toBeNull()
    expect(document.getElementById('a11y-glare-overlay')).not.toBeNull()
  })

  it('applique un flou peripherique qui suit la souris', async () => {
    await updateTool({
      preset: 'peripheral-blur-mouse',
      intensity: 0.75,
      tunnelRadius: 0.4,
    })

    const overlay = document.getElementById('a11y-peripheral-blur-mouse-overlay')
    expect(overlay).not.toBeNull()
    expect(overlay?.getAttribute('style')).toContain('backdrop-filter: blur(')

    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 120, clientY: 60 }))
    await Promise.resolve()

    expect(overlay?.getAttribute('style')).toContain('circle at 120px 60px')
  })

  it('genere des floaters avec style d animation', async () => {
    await updateTool({
      preset: 'floaters',
      intensity: 0.7,
      floaterDensity: 0.9,
      floaterSpeed: 0.4,
      floaterOpacity: 0.6,
    })

    const overlay = document.getElementById('a11y-floaters-overlay')
    expect(overlay).not.toBeNull()
    expect(overlay?.children.length).toBeGreaterThan(6)
    expect(document.getElementById('a11y-floater-style')).not.toBeNull()
  })

  it('retourne un etat hydrate avec valeurs normalisees', async () => {
    await updateTool({ preset: 'glare', intensity: 2, glareStrength: -1 })

    const state = visualSimTool.getSnapshot?.() ?? {}
    expect(state.preset).toBe('glare')
    expect(state.intensity).toBe(1)
    expect(state.glareStrength).toBe(0)
    expect(state.tunnelRadius).toBe(0.5)
  })

  it('disable nettoie tous les artefacts dom', async () => {
    await updateTool({ preset: 'floaters', intensity: 1 })
    expect(hasAnyOverlay()).toBe(true)

    await visualSimTool.disable()

    expect(hasAnyOverlay()).toBe(false)
    expect(document.getElementById('a11y-visual-sim-style')).toBeNull()
    expect(document.getElementById('a11y-floater-style')).toBeNull()
  })

  it('desactive la simulation via Escape', async () => {
    await visualSimTool.enable()
    await updateTool({ preset: 'tunnel-vision-mouse', intensity: 0.9 })
    expect(document.getElementById('a11y-tunnel-mouse-overlay')).not.toBeNull()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await Promise.resolve()

    expect(document.getElementById('a11y-tunnel-mouse-overlay')).toBeNull()
  })
})
