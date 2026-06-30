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

  it('marks skipped heading levels', () => {
    document.body.innerHTML = `
      <h1>Accueil</h1>
      <h3>Permis</h3>
      <h2>Contact</h2>
      <h4>Adresse</h4>
    `

    const tree = collectHeadingTree()
    const skippedH3 = tree[0].children?.[0]
    const skippedH4 = tree[0].children?.[1].children?.[0]

    expect(skippedH3?.headingLevelIssue).toEqual({
      type: 'skipped-level',
      fromLevel: 1,
      toLevel: 3,
      expectedLevel: 2,
    })
    expect(skippedH4?.headingLevelIssue).toEqual({
      type: 'skipped-level',
      fromLevel: 2,
      toLevel: 4,
      expectedLevel: 3,
    })
  })

  it('marks a first heading that starts below h1', () => {
    document.body.innerHTML = '<h2>Section sans h1</h2>'

    const tree = collectHeadingTree()

    expect(tree[0].headingLevelIssue).toEqual({
      type: 'skipped-level',
      fromLevel: 0,
      toLevel: 2,
      expectedLevel: 1,
    })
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
      <iframe src="/untitled"></iframe>
      <aside aria-hidden="true">Menu cache</aside>
    `

    const snapshot = collectPageOutline()

    expect(snapshot.title).toBe('Page test')
    expect(snapshot.landmarks.map((item) => item.label)).toContain('Entete')
    expect(snapshot.landmarks.find((item) => item.label === 'Entete')).toMatchObject({
      tagName: 'header',
      semanticRole: 'banner',
      semanticSource: 'native',
      nameSource: 'content',
    })
    expect(snapshot.forms.map((item) => item.label)).toEqual(['Recherche', 'Inscription'])
    expect(snapshot.forms[0].nameSource).toBe('aria-label')
    expect(snapshot.forms[1].nameSource).toBe('aria-label')
    expect(snapshot.regions.map((item) => item.label)).toContain('Filtres')
    expect(snapshot.regions.find((item) => item.label === 'Filtres')).toMatchObject({
      tagName: 'section',
      semanticRole: 'section',
      semanticSource: 'native',
      nameSource: 'aria-label',
    })
    expect(snapshot.dialogs.map((item) => item.label)).toContain('Confirmation')
    expect(snapshot.dialogs[0].nameSource).toBe('aria-label')
    expect(snapshot.iframes.map((item) => item.label)).toContain('Carte')
    expect(snapshot.iframes[0].nameSource).toBe('title')
    expect(snapshot.iframes[1].nameSource).toBe('none')
    expect(snapshot.hiddenZones[0].hiddenReason).toBe('aria-hidden')
  })

  it('qualifies explicit landmark and region roles', () => {
    document.body.innerHTML = `
      <div role="navigation" aria-label="Menu principal"></div>
      <div role="region" aria-label="Etat du dossier"></div>
    `

    const snapshot = collectPageOutline()

    expect(snapshot.landmarks[0]).toMatchObject({
      tagName: 'div',
      semanticRole: 'navigation',
      semanticSource: 'role',
      nameSource: 'aria-label',
    })
    expect(snapshot.regions[0]).toMatchObject({
      tagName: 'div',
      semanticRole: 'region',
      semanticSource: 'role',
      nameSource: 'aria-label',
    })
  })
})
