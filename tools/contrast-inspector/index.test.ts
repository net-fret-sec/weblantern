import { describe, expect, it } from 'vitest'
import { contrastInspectorTool } from './index'

describe('contrastInspectorTool', () => {
  it('expose une couleur de surlignage par defaut valide', () => {
    const snapshot = contrastInspectorTool.getSnapshot?.() ?? {}
    expect(snapshot.highlightColor).toMatch(/^#[0-9a-f]{6}$/i)
  })
})
