import { describe, expect, it } from 'vitest'
import {
  analyzeFocusPixels,
  analyzeTextPixels,
  buildRenderedPaletteFromPixels,
  focusMotionSettleDelayMs,
  type PixelGrid,
} from './renderedContrast'

function grid(width: number, height: number, fill: [number, number, number]): PixelGrid {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = fill[0]
    data[i + 1] = fill[1]
    data[i + 2] = fill[2]
    data[i + 3] = 255
  }
  return { width, height, data }
}

function setRect(
  target: PixelGrid,
  x0: number,
  y0: number,
  width: number,
  height: number,
  color: [number, number, number],
): void {
  for (let y = y0; y < y0 + height; y += 1) {
    for (let x = x0; x < x0 + width; x += 1) {
      const i = (y * target.width + x) * 4
      target.data[i] = color[0]
      target.data[i + 1] = color[1]
      target.data[i + 2] = color[2]
      target.data[i + 3] = 255
    }
  }
}

describe('rendered contrast pixel segmentation', () => {
  it('calcule une courte attente quand le focus est anime', () => {
    const button = document.createElement('button')
    button.style.transitionDuration = '120ms'
    button.style.transitionDelay = '30ms'
    document.body.append(button)

    const delay = focusMotionSettleDelayMs(button)

    expect(delay).toBeGreaterThanOrEqual(150)
    expect(delay).toBeLessThanOrEqual(450)
    button.remove()
  })

  it('isole un texte sombre sur fond clair par capture masquee', () => {
    const source = grid(20, 10, [255, 255, 255])
    const masked = grid(20, 10, [255, 255, 255])
    setRect(source, 2, 2, 16, 4, [0, 0, 0])

    const result = analyzeTextPixels(source, masked)

    expect(result).not.toBeNull()
    expect(result?.foreground).toBe('rgb(0, 0, 0)')
    expect(result?.background).toBe('rgb(255, 255, 255)')
    expect(result?.ratio).toBeGreaterThan(20)
  })

  it('isole un texte clair sur fond sombre par capture masquee', () => {
    const source = grid(20, 10, [0, 0, 0])
    const masked = grid(20, 10, [0, 0, 0])
    setRect(source, 2, 2, 16, 4, [255, 255, 255])

    const result = analyzeTextPixels(source, masked)

    expect(result).not.toBeNull()
    expect(result?.ratio).toBeGreaterThan(20)
  })

  it('construit une palette rendue sur fond multicolore', () => {
    const pixels = grid(20, 10, [255, 255, 255])
    setRect(pixels, 0, 0, 10, 10, [0, 0, 0])
    setRect(pixels, 10, 0, 10, 10, [200, 0, 0])

    const palette = buildRenderedPaletteFromPixels(pixels)

    expect(palette).toBeDefined()
    expect(palette?.simplified.length).toBeGreaterThanOrEqual(2)
  })

  it('signale un outline focus contraste', () => {
    const unfocused = grid(20, 10, [255, 255, 255])
    const focused = grid(20, 10, [255, 255, 255])
    setRect(focused, 0, 0, 20, 1, [0, 0, 0])
    setRect(focused, 0, 9, 20, 1, [0, 0, 0])

    const result = analyzeFocusPixels(focused, unfocused)

    expect(result.status).toBe('visible')
    expect(result.ratio).toBeGreaterThan(3)
  })

  it('signale un changement de fond faible contraste', () => {
    const unfocused = grid(20, 10, [245, 245, 245])
    const focused = grid(20, 10, [220, 220, 220])

    const result = analyzeFocusPixels(focused, unfocused)

    expect(result.status).toBe('low-contrast')
    expect(result.ratio).toBeLessThan(3)
  })

  it('signale quand aucun changement focus n est detecte', () => {
    const unfocused = grid(20, 10, [255, 255, 255])
    const focused = grid(20, 10, [255, 255, 255])

    const result = analyzeFocusPixels(focused, unfocused)

    expect(result.status).toBe('not-detected')
  })
})
