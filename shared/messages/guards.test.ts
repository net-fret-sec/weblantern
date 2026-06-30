import { describe, expect, it } from 'vitest'
import { isContentToUIEvent, isUIToContentCommand } from './guards'

describe('runtime message guards', () => {
  it('accepts audit element pick commands', () => {
    expect(isUIToContentCommand({ type: 'AUDIT_ELEMENT_PICK_START' })).toBe(true)
  })

  it('accepts page outline highlight commands', () => {
    expect(
      isUIToContentCommand({
        type: 'PAGE_OUTLINE_HIGHLIGHT',
        selector: 'main h1',
        highlightColor: '#ffbf47',
      }),
    ).toBe(true)
    expect(isUIToContentCommand({ type: 'PAGE_OUTLINE_HIGHLIGHT' })).toBe(true)
    expect(
      isUIToContentCommand({
        type: 'PAGE_OUTLINE_HIGHLIGHT',
        highlightColor: 42,
      }),
    ).toBe(false)
  })

  it('accepts audit picked events with serialized elements', () => {
    expect(
      isContentToUIEvent({
        type: 'AUDIT_ELEMENT_PICKED',
        element: {
          tagName: 'button',
          classList: [],
          selector: '#save',
          rect: {
            top: 0,
            left: 0,
            width: 1,
            height: 1,
            bottom: 1,
            right: 1,
          },
        },
      }),
    ).toBe(true)
  })

  it('accepts page outline and accessible name events', () => {
    expect(
      isContentToUIEvent({
        type: 'PAGE_OUTLINE_SNAPSHOT_READY',
        snapshot: {
          url: 'https://example.test',
          title: 'Example',
          capturedAt: '2026-06-16T12:00:00Z',
          headings: [],
          landmarks: [],
          forms: [],
          regions: [],
          dialogs: [],
          iframes: [],
          hiddenZones: [],
        },
      }),
    ).toBe(true)

    expect(
      isContentToUIEvent({
        type: 'ACCESSIBLE_NAME_INSPECTED',
        inspection: {
          element: {
            tagName: 'button',
            classList: [],
            selector: '#save',
            rect: {
              top: 0,
              left: 0,
              width: 1,
              height: 1,
              bottom: 1,
              right: 1,
            },
          },
          role: 'button',
          name: 'Save',
          description: '',
          nameSources: [],
          descriptionSources: [],
        },
      }),
    ).toBe(true)
  })

  it('rejects invalid runtime messages', () => {
    expect(isUIToContentCommand({ type: 'TOOL_START', toolId: 'unknown-tool' })).toBe(false)
    expect(isUIToContentCommand({ type: 'TOOL_UPDATE', toolId: 'typography' })).toBe(false)
    expect(isContentToUIEvent({ type: 'TOOL_RESULT_READY', toolId: 'typography' })).toBe(false)
    expect(
      isContentToUIEvent({
        type: 'FOCUS_EVENT_RECORDED',
        sequence: 1,
        element: {},
        timestamp: Date.now(),
        focusVisibility: { status: 'visible' },
        isInViewport: true,
        inputSource: 'voice',
      }),
    ).toBe(false)
  })
})
