// Contrat commun pour tous les outils d'inspection a11y

export type ToolId =
  | 'focus-path'
  | 'visual-sim'
  | 'typography'
  | 'contrast-inspector'
  | 'page-outline'
  | 'accessible-name-explorer'

export interface ToolStartCommand {
  toolId: ToolId
}

export interface ToolStopCommand {
  toolId: ToolId
}

export interface ToolStartResult {
  ok: true
  toolId: ToolId
}

export interface ToolStopResult {
  ok: true
  toolId: ToolId
}

export interface ToolModule {
  readonly id: ToolId
  readonly label: string
  readonly description: string
  enable(): Promise<void>
  disable(): Promise<void>
  cleanup(): Promise<void>
  configure?(options: unknown): Promise<void>
  getSnapshot?(): Record<string, unknown> | undefined
  exportResult?(): Promise<unknown> | unknown
}

export interface ToolDefinition {
  id: ToolId
  start(command: ToolStartCommand): Promise<ToolStartResult>
  stop(command: ToolStopCommand): Promise<ToolStopResult>
  getState?(): Promise<ToolState>
}

export interface ToolState {
  id: ToolId
  active: boolean
  options?: Record<string, unknown>
}

// Résultat d'analyse générique
export interface AnalysisResult {
  type: 'info' | 'warning' | 'error' | 'unknown'
  message: string
  element?: SerializedElement
  contrast?: ContrastAnalysisResult
  preview?: ElementPreview
  analysisPreview?: ElementPreview
  maskedPreview?: ElementPreview
  renderedPalette?: RenderedPaletteMeta
}

export interface ElementPreview {
  dataUrl: string
  width: number
  height: number
}

export interface RenderedColorSample {
  rgb: string
  hex: string
  percentage: number
}

export interface RenderedPaletteMeta {
  simplified: RenderedColorSample[]
  adaptive: RenderedColorSample[]
  selectedCount: number
  complexity: 'simple' | 'complex'
  normalizedError: number
  debug?: RenderedPaletteDebugMeta
}

export interface RenderedPaletteDebugMeta {
  twoColorError: number
  selectedError: number
  improvement: number
  minorColorShare: number
  forcedSimplified: boolean
  usedTextMask?: boolean
  maskCoverage?: number
}

export type ContrastAnalysisSource = 'rendered' | 'dom-fallback' | 'unknown'
export type ContrastConfidence = 'low' | 'medium' | 'high'

export interface ContrastAnalysisResult {
  source: ContrastAnalysisSource
  ratio?: number
  ratioRaw?: number
  level?: WCAGLevelLabel
  confidence: ContrastConfidence
  foreground: string
  background: string
  isLargeText: boolean
  foregroundAlpha: number
  backgroundAlpha: number
  usesAlphaCompositing?: boolean
  renderedCoverage?: number
  notes?: string[]
  debug?: Record<string, unknown>
  declaredColors?: {
    foreground: string
    backgroundLayers: string[]
  }
  expectedColors?: {
    foreground: string
    background: string
  }
}

export type WCAGLevelLabel = 'AAA' | 'AA' | 'AA-Large' | 'Fail'

export interface FocusVisibilityAnalysis {
  status: 'visible' | 'low-contrast' | 'not-detected' | 'not-analyzed' | 'unknown'
  ratio?: number
  source?: 'rendered' | 'dom-fallback'
  reason?: string
  foreground?: string
  background?: string
  confidence?: ContrastConfidence
  coverage?: number
}

// Représentation sérialisable d'un élément DOM (pour les messages)
export interface SerializedElement {
  tagName: string
  id?: string
  classList: string[]
  role?: string
  ariaLabel?: string
  textContent?: string
  rect: DOMRectLike
  selector: string
}

export interface DOMRectLike {
  top: number
  left: number
  width: number
  height: number
  bottom: number
  right: number
}

// ─── Journal d'audit ─────────────────────────────────────────────────────────

export type AuditSeverity = 'undetermined' | 'minor' | 'moderate' | 'major' | 'blocking'

export type AuditAssessment =
  | 'not-reviewed'
  | 'works-as-expected'
  | 'needs-attention'
  | 'issue-observed'
  | 'not-applicable'
  | 'blocked'

export type AuditConfidence = 'low' | 'medium' | 'high' | 'not-set'

export interface AuditCatalogRef {
  id: string
  version: string
  locale: string
}

export interface AuditProject {
  name: string
  auditor?: string
  notes?: string
}

export interface AuditScope {
  type: 'page' | 'site' | 'flow' | 'component' | 'application'
  label?: string
  notes?: string
}

export interface AuditTarget {
  id: string
  kind: 'url' | 'route' | 'flow' | 'component' | 'document'
  label: string
  url?: string
  route?: string
  notes?: string
}

export interface AuditLocator {
  selector?: string
  textQuote?: string
  component?: string
  domPath?: string
}

export interface AuditWcagRef {
  standard: 'WCAG' | string
  criterion: string
}

export interface AuditNote {
  id: string
  text: string
  createdAt: string
  author?: string
}

export type AuditEvidenceType =
  | 'screenshot'
  | 'focus-path'
  | 'dom-snapshot'
  | 'tool-result'
  | 'text-note'
  | 'video'
  | 'external-link'

export interface AuditEvidence {
  id: string
  type: AuditEvidenceType
  createdAt: string
  label?: string
  uri?: string
  dataUrl?: string
  toolId?: ToolId | string
  payload?: unknown
}

export interface AuditEntry {
  id: string
  summary: string
  observationId?: string
  targetId: string
  locator?: AuditLocator
  wcagRefs?: AuditWcagRef[]
  assessment: AuditAssessment
  confidence: AuditConfidence
  impact: AuditSeverity
  notes: AuditNote[]
  evidence: AuditEvidence[]
  createdAt: string
  updatedAt: string
}

export interface AuditSession {
  $schema?: string
  id: string
  catalog: AuditCatalogRef
  project: AuditProject
  scope: AuditScope
  status: 'planned' | 'in-progress' | 'paused' | 'completed' | 'archived'
  startedAt: string
  updatedAt?: string
  completedAt?: string | null
  targets: AuditTarget[]
  entries: AuditEntry[]
}

// ─── Carte de page ───────────────────────────────────────────────────────────

export type PageOutlineItemKind =
  | 'heading'
  | 'landmark'
  | 'form'
  | 'region'
  | 'dialog'
  | 'iframe'
  | 'hidden'

export interface PageOutlineItem {
  id: string
  kind: PageOutlineItemKind
  label: string
  selector: string
  tagName?: string
  semanticRole?: string
  semanticSource?: 'native' | 'role'
  nameSource?: 'aria-labelledby' | 'aria-label' | 'title' | 'content' | 'none'
  level?: number
  headingLevelIssue?: {
    type: 'skipped-level'
    fromLevel: number
    toLevel: number
    expectedLevel: number
  }
  role?: string
  hiddenReason?: string
  children?: PageOutlineItem[]
}

export interface PageOutlineSnapshot {
  url: string
  title: string
  capturedAt: string
  headings: PageOutlineItem[]
  landmarks: PageOutlineItem[]
  forms: PageOutlineItem[]
  regions: PageOutlineItem[]
  dialogs: PageOutlineItem[]
  iframes: PageOutlineItem[]
  hiddenZones: PageOutlineItem[]
}

// ─── Accessible Name Explorer ────────────────────────────────────────────────

export interface AccessibleNameSource {
  source: string
  value: string
}

export interface AccessibleNameInspection {
  element: SerializedElement
  role: string
  name: string
  description: string
  nameSources: AccessibleNameSource[]
  descriptionSources: AccessibleNameSource[]
}

// ─── Export stable ────────────────────────────────────────────────────────────

export interface ToolExportPage {
  url: string
  title: string
}

export interface ToolExportEnvelope<T = unknown> {
  schemaVersion: '1'
  tool: ToolId
  createdAt: string
  page: ToolExportPage
  results: T
}
