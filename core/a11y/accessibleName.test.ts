import { describe, expect, it, beforeEach } from 'vitest'
import { inspectAccessibleName } from './accessibleName'

describe('inspectAccessibleName', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('uses aria-label before visible text', () => {
    document.body.innerHTML = '<button aria-label="Rechercher">Icon</button>'
    const button = document.querySelector('button')!

    const inspection = inspectAccessibleName(button)

    expect(inspection.role).toBe('button')
    expect(inspection.name).toBe('Rechercher')
    expect(inspection.nameSources[0]).toEqual({
      source: 'aria-label',
      value: 'Rechercher',
    })
  })

  it('uses aria-labelledby and aria-describedby references', () => {
    document.body.innerHTML = `
      <span id="name">Envoyer</span>
      <span id="hint">Envoie le formulaire courant</span>
      <button aria-labelledby="name" aria-describedby="hint">Fallback</button>
    `
    const button = document.querySelector('button')!

    const inspection = inspectAccessibleName(button)

    expect(inspection.name).toBe('Envoyer')
    expect(inspection.description).toBe('Envoie le formulaire courant')
  })

  it('uses native label text for form controls', () => {
    document.body.innerHTML = '<label>Courriel <input type="email"></label>'
    const input = document.querySelector('input')!

    const inspection = inspectAccessibleName(input)

    expect(inspection.role).toBe('textbox')
    expect(inspection.name).toBe('Courriel')
  })

  it('uses image alt text', () => {
    document.body.innerHTML = '<img src="/logo.png" alt="Logo du service">'
    const image = document.querySelector('img')!

    const inspection = inspectAccessibleName(image)

    expect(inspection.role).toBe('img')
    expect(inspection.name).toBe('Logo du service')
  })
})
