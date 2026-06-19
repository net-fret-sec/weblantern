import { describe, expect, it } from 'vitest'
import {
  createAuditEntry,
  createDefaultAuditSession,
  ensureTargetForPage,
  findAuditEntryForElement,
  LEGACY_AUDIT_STORAGE_KEY,
  normalizeAuditSession,
  AUDIT_STORAGE_KEY,
  type AuditEntryDraft,
} from './auditSession'
import type { SerializedElement } from '../../shared/types'

describe('audit session state helpers', () => {
  it('creates a default session with the current page as target', () => {
    const session = createDefaultAuditSession({
      url: 'https://example.test/connexion',
      title: 'Connexion',
    })

    expect(session.status).toBe('in-progress')
    expect(session.targets[0]).toMatchObject({
      kind: 'url',
      label: 'Connexion',
      url: 'https://example.test/connexion',
    })
  })

  it('uses the WebLantern catalog id for new sessions', () => {
    const session = createDefaultAuditSession()

    expect(session.catalog.id).toBe('weblantern-observation-catalog-fr-ca')
  })

  it('exposes distinct current and legacy storage keys', () => {
    expect(AUDIT_STORAGE_KEY).toBe('weblantern.auditSession.v1')
    expect(LEGACY_AUDIT_STORAGE_KEY).toBe('a11yBuddy.auditSession.v1')
  })

  it('normalizes legacy entries by deriving a summary from observationId', () => {
    const fallback = createDefaultAuditSession()
    const normalized = normalizeAuditSession(
      {
        id: 'session-1',
        catalog: fallback.catalog,
        project: { name: 'Projet' },
        scope: { type: 'page' },
        status: 'in-progress',
        startedAt: '2026-06-16T12:00:00Z',
        targets: [{ id: 'target-1', kind: 'url', label: 'Page' }],
        entries: [
          {
            id: 'entry-1',
            observationId: 'focus-is-visible',
            targetId: 'target-1',
            assessment: 'issue-observed',
            confidence: 'high',
            impact: 'major',
            notes: [],
            evidence: [],
            createdAt: '2026-06-16T12:00:00Z',
            updatedAt: '2026-06-16T12:00:00Z',
          },
        ],
      },
      fallback,
    )

    expect(normalized.entries[0].summary).toBe('focus-is-visible')
    expect(normalized.entries[0].impact).toBe('major')
  })

  it('creates entries with selector, WCAG reference, screenshot data URL and element evidence', () => {
    const draft: AuditEntryDraft = {
      summary: 'Focus invisible',
      selector: '#login-submit',
      textQuote: 'Se connecter',
      wcagCriterion: '2.4.7',
      severity: 'major',
      comment: 'Le focus est masque.',
      screenshotDataUrl: 'data:image/png;base64,abc',
    }
    const element: SerializedElement = {
      tagName: 'button',
      id: 'login-submit',
      classList: [],
      textContent: 'Se connecter',
      selector: '#login-submit',
      rect: {
        top: 0,
        left: 0,
        width: 10,
        height: 10,
        bottom: 10,
        right: 10,
      },
    }

    const entry = createAuditEntry(draft, 'target-1', element)

    expect(entry.summary).toBe('Focus invisible')
    expect(entry.locator?.selector).toBe('#login-submit')
    expect(entry.wcagRefs?.[0]).toEqual({ standard: 'WCAG', criterion: '2.4.7' })
    expect(entry.evidence.some((item) => item.dataUrl === 'data:image/png;base64,abc')).toBe(true)
    expect(entry.evidence.some((item) => item.type === 'dom-snapshot')).toBe(true)
  })

  it('reuses an existing target for the same page URL', () => {
    const session = createDefaultAuditSession({
      url: 'https://example.test/a',
      title: 'A',
    })

    const target = ensureTargetForPage(session, {
      url: 'https://example.test/a',
      title: 'A bis',
    })

    expect(target.id).toBe(session.targets[0].id)
    expect(session.targets).toHaveLength(1)
  })

  it('finds journal entries by selector, page and tool evidence without crossing pages', () => {
    const session = createDefaultAuditSession({
      url: 'https://example.test/a',
      title: 'A',
    })
    const otherTarget = ensureTargetForPage(session, {
      url: 'https://example.test/b',
      title: 'B',
    })
    const element: SerializedElement = {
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
    }

    session.entries.push(
      {
        id: 'entry-a',
        summary: 'Nom accessible a verifier',
        targetId: session.targets[0].id,
        locator: { selector: '#save' },
        assessment: 'needs-attention',
        confidence: 'not-set',
        impact: 'undetermined',
        notes: [],
        evidence: [
          {
            id: 'evidence-a',
            type: 'dom-snapshot',
            createdAt: '2026-06-19T12:00:00Z',
            toolId: 'accessible-name-explorer',
          },
        ],
        createdAt: '2026-06-19T12:00:00Z',
        updatedAt: '2026-06-19T12:00:00Z',
      },
      {
        id: 'entry-b',
        summary: 'Autre page',
        targetId: otherTarget.id,
        locator: { selector: '#save' },
        assessment: 'needs-attention',
        confidence: 'not-set',
        impact: 'undetermined',
        notes: [],
        evidence: [
          {
            id: 'evidence-b',
            type: 'dom-snapshot',
            createdAt: '2026-06-19T12:00:00Z',
            toolId: 'accessible-name-explorer',
          },
        ],
        createdAt: '2026-06-19T12:00:00Z',
        updatedAt: '2026-06-19T12:00:00Z',
      },
    )

    expect(
      findAuditEntryForElement(
        session,
        element,
        { url: 'https://example.test/a', title: 'A' },
        'accessible-name-explorer',
      )?.id,
    ).toBe('entry-a')
    expect(
      findAuditEntryForElement(
        session,
        element,
        { url: 'https://example.test/a', title: 'A' },
        'page-outline',
      ),
    ).toBeNull()
  })
})
