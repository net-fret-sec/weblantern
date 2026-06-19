import { reactive, watch } from 'vue'
import type {
  AuditEntry,
  AuditEvidence,
  AuditLocator,
  AuditSession,
  AuditSeverity,
  AuditTarget,
  AuditWcagRef,
  SerializedElement,
  ToolId,
} from '../../shared/types'

export const AUDIT_STORAGE_KEY = 'weblantern.auditSession.v1'
export const LEGACY_AUDIT_STORAGE_KEY = 'a11yBuddy.auditSession.v1'

export interface ActiveAuditPage {
  url: string
  title: string
}

export interface AuditEntryDraft {
  summary: string
  selector: string
  textQuote: string
  wcagCriterion: string
  severity: AuditSeverity
  comment: string
  screenshotDataUrl?: string
}

export interface AuditEntryElementOptions {
  toolId?: ToolId | string
}

export interface AuditEntryToggleResult {
  action: 'added' | 'removed'
  entry: AuditEntry
}

function nowIso(): string {
  return new Date().toISOString()
}

function slugPart(value: string): string {
  const normalized = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'item'
}

export function makeAuditId(prefix: string, seed = ''): string {
  const suffix = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${slugPart(seed)}-${suffix}`
}

export function createDefaultAuditSession(page?: ActiveAuditPage): AuditSession {
  const timestamp = nowIso()
  const targetUrl = page?.url ?? ''
  const targetTitle = page?.title || targetUrl || 'Page courante'
  const target: AuditTarget = {
    id: makeAuditId('target', targetTitle),
    kind: 'url',
    label: targetTitle,
    ...(targetUrl ? { url: targetUrl } : {}),
  }

  return {
    $schema: './schemas/audit-session.schema.json',
    id: makeAuditId('session', targetTitle),
    catalog: {
      id: 'weblantern-observation-catalog-fr-ca',
      version: '0.1.0',
      locale: 'fr-CA',
    },
    project: {
      name: 'Audit local',
    },
    scope: {
      type: 'page',
      label: targetTitle,
    },
    status: 'in-progress',
    startedAt: timestamp,
    updatedAt: timestamp,
    completedAt: null,
    targets: [target],
    entries: [],
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isSeverity(value: unknown): value is AuditSeverity {
  return (
    value === 'undetermined' ||
    value === 'minor' ||
    value === 'moderate' ||
    value === 'major' ||
    value === 'blocking'
  )
}

export function normalizeAuditSession(value: unknown, fallback: AuditSession): AuditSession {
  if (!isObject(value)) return fallback
  if (!Array.isArray(value.targets) || !Array.isArray(value.entries)) return fallback

  const targets = value.targets
    .filter(isObject)
    .map((target): AuditTarget => ({
      id: typeof target.id === 'string' && target.id ? target.id : makeAuditId('target', ''),
      kind: target.kind === 'route' || target.kind === 'flow' || target.kind === 'component' || target.kind === 'document'
        ? target.kind
        : 'url',
      label: typeof target.label === 'string' && target.label ? target.label : 'Cible',
      ...(typeof target.url === 'string' ? { url: target.url } : {}),
      ...(typeof target.route === 'string' ? { route: target.route } : {}),
      ...(typeof target.notes === 'string' ? { notes: target.notes } : {}),
    }))

  const entries = value.entries
    .filter(isObject)
    .map((entry): AuditEntry => {
      const notes = Array.isArray(entry.notes) ? entry.notes.filter(isObject) : []
      const evidence = Array.isArray(entry.evidence) ? entry.evidence.filter(isObject) : []
      const locator = isObject(entry.locator) ? entry.locator : undefined

      return {
        id: typeof entry.id === 'string' && entry.id ? entry.id : makeAuditId('entry', ''),
        summary: typeof entry.summary === 'string' && entry.summary
          ? entry.summary
          : typeof entry.observationId === 'string'
            ? entry.observationId
            : 'Constat sans titre',
        ...(typeof entry.observationId === 'string' ? { observationId: entry.observationId } : {}),
        targetId: typeof entry.targetId === 'string' && entry.targetId
          ? entry.targetId
          : targets[0]?.id ?? fallback.targets[0]?.id ?? makeAuditId('target', ''),
        ...(locator
          ? {
              locator: {
                ...(typeof locator.selector === 'string' ? { selector: locator.selector } : {}),
                ...(typeof locator.textQuote === 'string' ? { textQuote: locator.textQuote } : {}),
                ...(typeof locator.component === 'string' ? { component: locator.component } : {}),
                ...(typeof locator.domPath === 'string' ? { domPath: locator.domPath } : {}),
              },
            }
          : {}),
        ...(Array.isArray(entry.wcagRefs) ? { wcagRefs: entry.wcagRefs as AuditWcagRef[] } : {}),
        assessment: entry.assessment === 'works-as-expected' ||
          entry.assessment === 'needs-attention' ||
          entry.assessment === 'issue-observed' ||
          entry.assessment === 'not-applicable' ||
          entry.assessment === 'blocked'
          ? entry.assessment
          : 'not-reviewed',
        confidence: entry.confidence === 'low' ||
          entry.confidence === 'medium' ||
          entry.confidence === 'high'
          ? entry.confidence
          : 'not-set',
        impact: isSeverity(entry.impact) ? entry.impact : 'undetermined',
        notes: notes.map((note) => ({
          id: typeof note.id === 'string' && note.id ? note.id : makeAuditId('note', ''),
          text: typeof note.text === 'string' ? note.text : '',
          createdAt: typeof note.createdAt === 'string' ? note.createdAt : nowIso(),
          ...(typeof note.author === 'string' ? { author: note.author } : {}),
        })).filter((note) => note.text.trim()),
        evidence: evidence.map((item) => ({
          id: typeof item.id === 'string' && item.id ? item.id : makeAuditId('evidence', ''),
          type: item.type === 'focus-path' ||
            item.type === 'dom-snapshot' ||
            item.type === 'tool-result' ||
            item.type === 'text-note' ||
            item.type === 'video' ||
            item.type === 'external-link'
            ? item.type
            : 'screenshot',
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowIso(),
          ...(typeof item.label === 'string' ? { label: item.label } : {}),
          ...(typeof item.uri === 'string' ? { uri: item.uri } : {}),
          ...(typeof item.dataUrl === 'string' ? { dataUrl: item.dataUrl } : {}),
          ...(typeof item.toolId === 'string' ? { toolId: item.toolId } : {}),
          ...('payload' in item ? { payload: item.payload } : {}),
        })),
        createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : nowIso(),
        updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : nowIso(),
      }
    })

  return {
    $schema: typeof value.$schema === 'string' ? value.$schema : fallback.$schema,
    id: typeof value.id === 'string' && value.id ? value.id : fallback.id,
    catalog: isObject(value.catalog)
      ? {
          id: typeof value.catalog.id === 'string' ? value.catalog.id : fallback.catalog.id,
          version: typeof value.catalog.version === 'string' ? value.catalog.version : fallback.catalog.version,
          locale: typeof value.catalog.locale === 'string' ? value.catalog.locale : fallback.catalog.locale,
        }
      : fallback.catalog,
    project: isObject(value.project)
      ? {
          name: typeof value.project.name === 'string' && value.project.name ? value.project.name : fallback.project.name,
          ...(typeof value.project.auditor === 'string' ? { auditor: value.project.auditor } : {}),
          ...(typeof value.project.notes === 'string' ? { notes: value.project.notes } : {}),
        }
      : fallback.project,
    scope: isObject(value.scope)
      ? {
          type: value.scope.type === 'site' ||
            value.scope.type === 'flow' ||
            value.scope.type === 'component' ||
            value.scope.type === 'application'
            ? value.scope.type
            : 'page',
          ...(typeof value.scope.label === 'string' ? { label: value.scope.label } : {}),
          ...(typeof value.scope.notes === 'string' ? { notes: value.scope.notes } : {}),
        }
      : fallback.scope,
    status: value.status === 'planned' ||
      value.status === 'paused' ||
      value.status === 'completed' ||
      value.status === 'archived'
      ? value.status
      : 'in-progress',
    startedAt: typeof value.startedAt === 'string' ? value.startedAt : fallback.startedAt,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : fallback.updatedAt,
    completedAt: typeof value.completedAt === 'string' || value.completedAt === null ? value.completedAt : null,
    targets: targets.length ? targets : fallback.targets,
    entries,
  }
}

export function ensureTargetForPage(session: AuditSession, page: ActiveAuditPage): AuditTarget {
  const url = page.url
  const existing = session.targets.find((target) => target.url === url)
  if (existing) return existing

  const target: AuditTarget = {
    id: makeAuditId('target', page.title || page.url),
    kind: 'url',
    label: page.title || page.url || 'Page courante',
    ...(page.url ? { url: page.url } : {}),
  }
  session.targets.push(target)
  return target
}

function targetMatchesPage(target: AuditTarget, page?: ActiveAuditPage): boolean {
  if (!page) return true
  if (page.url) return target.url === page.url
  return target.label === page.title
}

function entryHasToolEvidence(entry: AuditEntry, toolId?: ToolId | string): boolean {
  if (!toolId) return true
  return entry.evidence.some((item) => item.toolId === toolId)
}

export function findAuditEntryForElement(
  session: AuditSession,
  element: SerializedElement,
  page?: ActiveAuditPage,
  toolId?: ToolId | string,
): AuditEntry | null {
  const selector = element.selector.trim()
  if (!selector) return null

  return session.entries.find((entry) => {
    if (entry.locator?.selector !== selector) return false
    if (!entryHasToolEvidence(entry, toolId)) return false

    const target = session.targets.find((item) => item.id === entry.targetId)
    return target ? targetMatchesPage(target, page) : !page
  }) ?? null
}

export function createAuditEntry(
  draft: AuditEntryDraft,
  targetId: string,
  element?: SerializedElement | null,
): AuditEntry {
  const timestamp = nowIso()
  const locator: AuditLocator = {
    ...(draft.selector.trim() ? { selector: draft.selector.trim() } : {}),
    ...(draft.textQuote.trim() ? { textQuote: draft.textQuote.trim() } : {}),
  }
  const wcagRefs: AuditWcagRef[] = draft.wcagCriterion.trim()
    ? [{ standard: 'WCAG', criterion: draft.wcagCriterion.trim() }]
    : []
  const evidence: AuditEvidence[] = []

  if (draft.screenshotDataUrl) {
    evidence.push({
      id: makeAuditId('evidence', 'screenshot'),
      type: 'screenshot',
      createdAt: timestamp,
      label: 'Capture visible de la page',
      dataUrl: draft.screenshotDataUrl,
    })
  }

  if (element) {
    evidence.push({
      id: makeAuditId('evidence', 'element'),
      type: 'dom-snapshot',
      createdAt: timestamp,
      label: 'Element selectionne',
      payload: element,
    })
  }

  return {
    id: makeAuditId('entry', draft.summary),
    summary: draft.summary.trim(),
    targetId,
    ...(Object.keys(locator).length ? { locator } : {}),
    ...(wcagRefs.length ? { wcagRefs } : {}),
    assessment: 'issue-observed',
    confidence: 'not-set',
    impact: draft.severity,
    notes: draft.comment.trim()
      ? [
          {
            id: makeAuditId('note', draft.summary),
            text: draft.comment.trim(),
            createdAt: timestamp,
          },
        ]
      : [],
    evidence,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

const auditSessionState = reactive<AuditSession>(createDefaultAuditSession())

let hydrated = false
let hydrationPromise: Promise<void> | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null

function replaceSession(session: AuditSession): void {
  Object.assign(auditSessionState, session)
}

async function getActivePage(): Promise<ActiveAuditPage> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
    return {
      url: tab?.url ?? '',
      title: tab?.title ?? '',
    }
  } catch {
    return { url: '', title: '' }
  }
}

async function persistNow(): Promise<void> {
  await browser.storage.local.set({ [AUDIT_STORAGE_KEY]: JSON.parse(JSON.stringify(auditSessionState)) })
}

function schedulePersist(): void {
  if (!hydrated) return
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    void persistNow().catch(() => undefined)
  }, 220)
}

export async function hydrateAuditSession(): Promise<void> {
  if (hydrated) return
  if (hydrationPromise) return hydrationPromise

  hydrationPromise = (async () => {
    const page = await getActivePage()
    const fallback = createDefaultAuditSession(page)
    try {
      const payload = await browser.storage.local.get([AUDIT_STORAGE_KEY, LEGACY_AUDIT_STORAGE_KEY])
      const storedSession = payload?.[AUDIT_STORAGE_KEY] ?? payload?.[LEGACY_AUDIT_STORAGE_KEY]
      replaceSession(normalizeAuditSession(storedSession, fallback))
    } catch {
      replaceSession(fallback)
    } finally {
      hydrated = true
    }
  })()

  await hydrationPromise
  hydrationPromise = null
}

export async function resetAuditSession(): Promise<void> {
  const page = await getActivePage()
  replaceSession(createDefaultAuditSession(page))
  hydrated = true
  await persistNow().catch(() => undefined)
}

export async function addAuditEntryFromDraft(
  draft: AuditEntryDraft,
  element?: SerializedElement | null,
): Promise<AuditEntry> {
  const page = await getActivePage()
  const target = ensureTargetForPage(auditSessionState, page)
  const entry = createAuditEntry(draft, target.id, element)
  auditSessionState.entries.unshift(entry)
  auditSessionState.updatedAt = nowIso()
  await persistNow().catch(() => undefined)
  return entry
}

export async function addAuditEntryFromElement(
  element: SerializedElement,
  summary: string,
  payload?: unknown,
  options: AuditEntryElementOptions = {},
): Promise<AuditEntry> {
  const page = await getActivePage()
  const target = ensureTargetForPage(auditSessionState, page)
  const timestamp = nowIso()
  const entry: AuditEntry = {
    id: makeAuditId('entry', summary),
    summary,
    targetId: target.id,
    locator: {
      selector: element.selector,
      ...(element.textContent ? { textQuote: element.textContent } : {}),
    },
    assessment: 'needs-attention',
    confidence: 'not-set',
    impact: 'undetermined',
    notes: [],
    evidence: [
      {
        id: makeAuditId('evidence', 'dom'),
        type: 'dom-snapshot',
        createdAt: timestamp,
        label: 'Element inspecte',
        ...(options.toolId ? { toolId: options.toolId } : {}),
        payload: payload ?? element,
      },
    ],
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  auditSessionState.entries.unshift(entry)
  auditSessionState.updatedAt = timestamp
  await persistNow().catch(() => undefined)
  return entry
}

export async function toggleAuditEntryFromElement(
  element: SerializedElement,
  summary: string,
  payload?: unknown,
  options: AuditEntryElementOptions = {},
): Promise<AuditEntryToggleResult> {
  const page = await getActivePage()
  const existing = findAuditEntryForElement(auditSessionState, element, page, options.toolId)

  if (existing) {
    await removeAuditEntry(existing.id)
    return {
      action: 'removed',
      entry: existing,
    }
  }

  const target = ensureTargetForPage(auditSessionState, page)
  const timestamp = nowIso()
  const entry: AuditEntry = {
    id: makeAuditId('entry', summary),
    summary,
    targetId: target.id,
    locator: {
      selector: element.selector,
      ...(element.textContent ? { textQuote: element.textContent } : {}),
    },
    assessment: 'needs-attention',
    confidence: 'not-set',
    impact: 'undetermined',
    notes: [],
    evidence: [
      {
        id: makeAuditId('evidence', 'dom'),
        type: 'dom-snapshot',
        createdAt: timestamp,
        label: 'Element inspecte',
        ...(options.toolId ? { toolId: options.toolId } : {}),
        payload: payload ?? element,
      },
    ],
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  auditSessionState.entries.unshift(entry)
  auditSessionState.updatedAt = timestamp
  await persistNow().catch(() => undefined)
  return {
    action: 'added',
    entry,
  }
}

export async function removeAuditEntry(id: string): Promise<void> {
  const index = auditSessionState.entries.findIndex((entry) => entry.id === id)
  if (index < 0) return
  auditSessionState.entries.splice(index, 1)
  auditSessionState.updatedAt = nowIso()
  await persistNow().catch(() => undefined)
}

export function buildAuditExportPayload(): AuditSession {
  return JSON.parse(JSON.stringify(auditSessionState)) as AuditSession
}

watch(
  auditSessionState,
  () => {
    schedulePersist()
  },
  { deep: true },
)

export function useAuditSession() {
  return {
    auditSessionState,
    hydrateAuditSession,
    resetAuditSession,
    addAuditEntryFromDraft,
    addAuditEntryFromElement,
    toggleAuditEntryFromElement,
    removeAuditEntry,
    buildAuditExportPayload,
  }
}
