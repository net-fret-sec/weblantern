import { describe, it, expect } from 'vitest'
import {
  contrastRatio,
  contrastRatioWithAlpha,
  contrastRatioWithAlphaDetails,
  getColorAlpha,
  wcagLevel,
} from './contrast'

describe('contrastRatio', () => {
  it('noir sur blanc → ratio ~21', () => {
    const ratio = contrastRatio('#000000', '#ffffff')
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeCloseTo(21, 0)
  })

  it('blanc sur blanc → ratio 1', () => {
    const ratio = contrastRatio('#ffffff', '#ffffff')
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeCloseTo(1, 1)
  })

  it('retourne null pour une couleur invalide', () => {
    expect(contrastRatio('notacolor', '#fff')).toBeNull()
  })

  it('gris moyen sur blanc → ratio ~3.95 (échoue AA corps)', () => {
    // #767676 sur #fff = ~4.54 (passe AA), tester un gris plus clair
    const ratio = contrastRatio('#999999', '#ffffff')
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeLessThan(4.5)
  })
})

describe('wcagLevel', () => {
  it('21:1 → AAA', () => expect(wcagLevel(21)).toBe('AAA'))
  it('7:1 → AAA', () => expect(wcagLevel(7)).toBe('AAA'))
  it('4.5:1 → AA', () => expect(wcagLevel(4.5)).toBe('AA'))
  it('3:1 texte normal → Fail', () => expect(wcagLevel(3, false)).toBe('Fail'))
  it('3:1 grand texte → AA-Large', () => expect(wcagLevel(3, true)).toBe('AA-Large'))
  it('2:1 → Fail', () => expect(wcagLevel(2)).toBe('Fail'))
})

describe('contrastRatioWithAlpha', () => {
  it('texte noir alpha 0.1 sur blanc → contraste faible', () => {
    const ratio = contrastRatioWithAlpha('rgba(0, 0, 0, 0.1)', ['rgb(255, 255, 255)'])
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeLessThan(2)
  })

  it('texte noir opaque sur fond blanc opaque conserve ~21', () => {
    const ratio = contrastRatioWithAlpha('rgb(0, 0, 0)', ['rgb(255, 255, 255)'])
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeCloseTo(21, 0)
  })

  it('compose plusieurs couches de fond semi-transparentes', () => {
    const ratio = contrastRatioWithAlpha('rgb(0, 0, 0)', [
      'rgba(255, 255, 255, 0.6)',
      'rgba(0, 120, 255, 0.5)',
    ])
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeGreaterThan(1)
    expect(ratio!).toBeLessThan(21)
  })

  it('retourne les couleurs effectives detaillees', () => {
    const details = contrastRatioWithAlphaDetails('rgba(0, 0, 0, 0.5)', [
      'rgb(255, 255, 255)',
    ])
    expect(details).not.toBeNull()
    expect(details?.effectiveColors.foreground).toContain('rgb')
    expect(details?.effectiveColors.background).toContain('rgb')
    expect(details?.ratio).toBeGreaterThan(1)
  })
})

describe('getColorAlpha', () => {
  it('retourne 1 pour une couleur opaque', () => {
    expect(getColorAlpha('rgb(0, 0, 0)')).toBe(1)
  })

  it('retourne alpha pour une couleur rgba', () => {
    expect(getColorAlpha('rgba(0, 0, 0, 0.25)')).toBeCloseTo(0.25, 2)
  })
})
