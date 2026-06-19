import { beforeEach, describe, expect, it } from 'vitest'
import { collectHeadingTree, collectPageOutline } from './pageOutline'

describe('page outline collection', () => {
  beforeEach(() => {
    document.title = 'Page test'
    document.body.innerHTML = ''
  })

  it('builds a nested heading tree', () => {
    document.body.innerHTML = `
      <h1>Accueil</h1>
      <h2>Services</h2>
      <h3>Permis</h3>
      <h2>Contact</h2>
    `

    const tree = collectHeadingTree()

    expect(tree).toHaveLength(1)
    expect(tree[0].label).toBe('Accueil')
    expect(tree[0].children?.map((item) => item.label)).toEqual(['Services', 'Contact'])
    expect(tree[0].children?.[0].children?.[0].label).toBe('Permis')
  })

  it('collects landmarks, forms, regions, dialogs, iframes and hidden zones', () => {
    document.body.innerHTML = `
      <header>Entete</header>
      <main id="content"><h1>Titre</h1></main>
      <form aria-label="Recherche"></form>
      <div role="form" aria-label="Inscription"></div>
      <section aria-label="Filtres"></section>
      <div role="dialog" aria-label="Confirmation"></div>
      <iframe title="Carte" src="/map"></iframe>
      <aside aria-hidden="true">Menu cache</aside>
    `

    const snapshot = collectPageOutline()

    expect(snapshot.title).toBe('Page test')
    expect(snapshot.landmarks.map((item) => item.label)).toContain('Entete')
    expect(snapshot.forms.map((item) => item.label)).toEqual(['Recherche', 'Inscription'])
    expect(snapshot.regions.map((item) => item.label)).toContain('Filtres')
    expect(snapshot.dialogs.map((item) => item.label)).toContain('Confirmation')
    expect(snapshot.iframes.map((item) => item.label)).toContain('Carte')
    expect(snapshot.hiddenZones[0].hiddenReason).toBe('aria-hidden')
  })
})
