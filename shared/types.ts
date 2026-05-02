// Contrat commun pour tous les outils d'inspection a11y

export type ToolId =
  | 'focus-path'
  | 'visual-sim'
  | 'typography'
  | 'contrast-inspector'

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
  contrast?: ContrastResultMeta
  preview?: ElementPreview
  analysisPreview?: ElementPreview
  maskedAnalysisPreview?: ElementPreview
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

export interface ContrastResultMeta {
  ratio: number
  ratioRaw?: number
  foreground: string
  background: string
  isLargeText: boolean
  foregroundAlpha: number
  backgroundAlpha: number
  usesAlphaCompositing?: boolean
  declaredColors?: {
    foreground: string
    backgroundLayers: string[]
  }
  expectedColors?: {
    foreground: string
    background: string
  }
  matchedColors?: {
    palette?: {
      foreground: string
      background: string
      ratio?: number
      distance?: number
    }
    local?: {
      foreground: string
      background: string
      ratio?: number
      distance?: number
    }
  }
  matchConfidence?: {
    score: number
    label: 'faible' | 'moyenne' | 'elevee'
    ratioDelta?: number
  }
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
