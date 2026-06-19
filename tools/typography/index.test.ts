import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { typographyTool } from './index'
import { sendEventToUI } from '../../shared/messages'

vi.mock('../../shared/messages', () => ({
  sendEventToUI: vi.fn().mockResolvedValue(undefined),
}))

const sendEventToUIMock = vi.mocked(sendEventToUI)

function defineReadonlyNumber(element: Element, property: 'clientWidth' | 'scrollWidth', value: number): void {
  Object.defineProperty(element, property, {
    configurable: true,
    value,
  })
}

describe('typography tool', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML = ''
    sendEventToUIMock.mockClear()
  })

  afterEach(async () => {
    await typographyTool.cleanup()
    document.head.innerHTML = ''
    document.body.innerHTML = ''
    sendEventToUIMock.mockClear()
  })

  it('normalizes options and applies local font-family fallbacks without loading Google Fonts', async () => {
    await typographyTool.enable()
    await typographyTool.configure?.({
      textScalePercent: 260,
      maxWidthCh: 12,
      fontFamily: 'lexend',
      lineHeight: 3,
      letterSpacingEm: -1,
      wordSpacingEm: 2,
      paragraphSpacingEm: 7,
      noJustify: true,
    })

    expect(typographyTool.getSnapshot?.()).toMatchObject({
      textScalePercent: 200,
      maxWidthCh: 45,
      fontFamily: 'lexend',
      lineHeight: 2.2,
      letterSpacingEm: 0,
      wordSpacingEm: 0.5,
      paragraphSpacingEm: 3,
      noJustify: true,
    })
    expect(document.head.querySelector('style#a11y-typo-dynamic')?.textContent).toContain('Lexend')
    expect(document.head.querySelector('link[href*="fonts.googleapis.com"]')).toBeNull()
  })

  it('removes typography styles on cleanup', async () => {
    await typographyTool.enable()
    await typographyTool.configure?.({ textScalePercent: 150 })

    expect(document.getElementById('a11y-typo-dynamic')).not.toBeNull()

    await typographyTool.cleanup()

    expect(document.getElementById('a11y-typo-dynamic')).toBeNull()
  })

  it('reports an info result when no overflow is detected', async () => {
    await typographyTool.enable()
    await typographyTool.configure?.({ analyzeOverflowsNow: true })

    expect(sendEventToUIMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'TOOL_RESULT_READY',
        toolId: 'typography',
        results: [
          expect.objectContaining({
            type: 'info',
          }),
        ],
      }),
    )
  })

  it('reports overflowing hidden content as a warning result', async () => {
    const box = document.createElement('div')
    box.id = 'overflowing'
    box.style.overflow = 'hidden'
    defineReadonlyNumber(box, 'clientWidth', 10)
    defineReadonlyNumber(box, 'scrollWidth', 30)
    document.body.append(box)

    await typographyTool.enable()
    await typographyTool.configure?.({ analyzeOverflowsNow: true })

    expect(sendEventToUIMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'TOOL_RESULT_READY',
        toolId: 'typography',
        results: [
          expect.objectContaining({
            type: 'warning',
            element: expect.objectContaining({
              selector: '#overflowing',
            }),
          }),
        ],
      }),
    )
  })
})
