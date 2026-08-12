<script lang="ts" setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import type {
  AccessibleNameInspection,
  AnalysisResult,
  PageOutlineItem,
  PageOutlineSnapshot,
  SerializedElement,
  ToolId,
  ToolState,
} from "../../shared/types"
import {
  isContentToUIEvent,
  isRuntimeErrorMessage,
  isToolStateSnapshotResult,
  sendCommandToContent,
  type FocusEventRecordedEvent,
  type UIToContentCommand,
} from "../../shared/messages"
import type {
  SimPreset,
  VisualSimIntensityByPreset,
  IntensityAdjustableSimPreset,
} from "../../tools/visual-sim/index"
import type { TypographyOptions as TypographyToolOptions } from "../../tools/typography/index"
import VisualSimOptions from "./options/VisualSimOptions.vue"
import TypographyOptions from "./options/TypographyOptions.vue"
import FocusPathResults from "./results/FocusPathResults.vue"
import ContrastResults from "./results/ContrastResults.vue"
import TypographyResults from "./results/TypographyResults.vue"
import PageOutlineResults from "./results/PageOutlineResults.vue"
import AccessibleNameResults from "./results/AccessibleNameResults.vue"
import AuditPanel from "./AuditPanel.vue"
import { useExtensionConfig } from "../state/extensionConfig"
import { findAuditEntryForElement, useAuditSession } from "../state/auditSession"
import { applyInterfaceLanguage } from "../../shared/i18n"
import { resolveLocaleFromPreference } from "../../shared/i18n/runtime"

interface ToolEntry {
  id: ToolId
  label: string
  description: string
  active: boolean
}

interface VisualSimPanelOptions {
  preset: SimPreset
  intensity: number
  intensityByPreset: VisualSimIntensityByPreset
  tunnelRadius: number
  glareStrength: number
  floaterDensity: number
  floaterSpeed: number
  floaterOpacity: number
}

interface ContrastInspectorPanelOptions {
  directTextOnly: boolean
}

type TypographyPanelAction = "analyze-overflows" | "start-element-pick"

type TopLevelView = "home" | "inspection" | "audit" | "config"
type ModuleStatus = "active" | "inactive" | "results" | "attention" | "error"

type ModuleErrors = Partial<Record<ToolId, string>>

type ExpandedModules = Record<ToolId, boolean>

const { t } = useI18n()

const DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET: VisualSimIntensityByPreset = {
  grayscale: 0.7,
  "low-contrast": 0.55,
  blur: 0.45,
  "tunnel-vision-mouse": 0.6,
  "peripheral-blur-mouse": 0.55,
  glare: 0.5,
  floaters: 0.5,
}

const SIM_PRESETS: SimPreset[] = [
  "none",
  "grayscale",
  "low-contrast",
  "blur",
  "tunnel-vision-mouse",
  "peripheral-blur-mouse",
  "glare",
  "floaters",
  "protanopia",
  "deuteranopia",
  "tritanopia",
]

function isSimPreset(value: unknown): value is SimPreset {
  return typeof value === "string" && SIM_PRESETS.includes(value as SimPreset)
}

function isIntensityAdjustablePreset(
  preset: SimPreset,
): preset is IntensityAdjustableSimPreset {
  return (
    preset === "grayscale" ||
    preset === "low-contrast" ||
    preset === "blur" ||
    preset === "tunnel-vision-mouse" ||
    preset === "peripheral-blur-mouse" ||
    preset === "glare" ||
    preset === "floaters"
  )
}

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback
  return Math.max(0, Math.min(1, value))
}

function clamp(value: unknown, fallback: number, min: number, max: number, step?: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback
  const clamped = Math.max(min, Math.min(max, value))
  if (typeof step === "number" && step > 0) {
    return Number((Math.round(clamped / step) * step).toFixed(2))
  }
  return clamped
}

function normalizeIntensityByPreset(value: unknown): VisualSimIntensityByPreset {
  const normalized: VisualSimIntensityByPreset = { ...DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET }
  if (typeof value !== "object" || value == null) return normalized

  for (const preset of Object.keys(DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET) as IntensityAdjustableSimPreset[]) {
    const raw = (value as Record<string, unknown>)[preset]
    if (typeof raw === "number" && Number.isFinite(raw)) {
      normalized[preset] = clamp01(raw, normalized[preset])
    }
  }

  return normalized
}

function normalizeVisualSimOptions(options: Record<string, unknown>): VisualSimPanelOptions | null {
  const preset = options.preset
  if (!isSimPreset(preset)) return null
  const intensityByPreset = normalizeIntensityByPreset(options.intensityByPreset)
  const isAdjustable = isIntensityAdjustablePreset(preset)
  const intensity = clamp01(
    options.intensity,
    isAdjustable ? intensityByPreset[preset] : 1,
  )
  if (isAdjustable) {
    intensityByPreset[preset] = intensity
  }

  return {
    preset,
    intensity,
    intensityByPreset,
    tunnelRadius: clamp01(options.tunnelRadius, 0.5),
    glareStrength: clamp01(options.glareStrength, 0.65),
    floaterDensity: clamp01(options.floaterDensity, 0.45),
    floaterSpeed: clamp01(options.floaterSpeed, 0.45),
    floaterOpacity: clamp01(options.floaterOpacity, 0.5),
  }
}

function normalizeTypographyOptions(options: Record<string, unknown>): TypographyToolOptions {
  const rawFontFamily = options.fontFamily
  const fontFamily =
    rawFontFamily === "default" || rawFontFamily === "atkinson" || rawFontFamily === "lexend"
      ? rawFontFamily
      : "default"

  return {
    textScalePercent: clamp(options.textScalePercent, 100, 100, 200, 25),
    maxWidthCh: clamp(options.maxWidthCh, 65, 45, 85, 5),
    fontFamily,
    lineHeight: clamp(options.lineHeight, 1.5, 1.2, 2.2, 0.05),
    letterSpacingEm: clamp(options.letterSpacingEm, 0.12, 0, 0.25, 0.01),
    wordSpacingEm: clamp(options.wordSpacingEm, 0.16, 0, 0.5, 0.01),
    paragraphSpacingEm: clamp(options.paragraphSpacingEm, 2, 0, 3, 0.1),
    noJustify: typeof options.noJustify === "boolean" ? options.noJustify : false,
    paused: typeof options.paused === "boolean" ? options.paused : false,
  }
}

const tools = ref<ToolEntry[]>([
  {
    id: "contrast-inspector",
    label: t("toolPanel.tools.contrast.label"),
    description: t("toolPanel.tools.contrast.description"),
    active: false,
  },
  {
    id: "page-outline",
    label: t("toolPanel.tools.pageOutline.label"),
    description: t("toolPanel.tools.pageOutline.description"),
    active: false,
  },
  {
    id: "accessible-name-explorer",
    label: t("toolPanel.tools.accessibleNameExplorer.label"),
    description: t("toolPanel.tools.accessibleNameExplorer.description"),
    active: false,
  },
  {
    id: "typography",
    label: t("toolPanel.tools.typography.label"),
    description: t("toolPanel.tools.typography.description"),
    active: false,
  },
  {
    id: "visual-sim",
    label: t("toolPanel.tools.visualSim.label"),
    description: t("toolPanel.tools.visualSim.description"),
    active: false,
  },
])

const focusEvents = ref<FocusEventRecordedEvent[]>([])
const focusEventKeys = new Set<string>()
const contrastResults = ref<AnalysisResult[]>([])
const typographyResults = ref<AnalysisResult[]>([])
const pageOutlineSnapshot = ref<PageOutlineSnapshot | null>(null)
const accessibleNameInspection = ref<AccessibleNameInspection | null>(null)
const activeView = ref<TopLevelView>("home")
const focusPathActive = ref(false)
const expandedModules = ref<ExpandedModules>({
  "focus-path": false,
  "contrast-inspector": false,
  "page-outline": false,
  "accessible-name-explorer": false,
  typography: false,
  "visual-sim": false,
})
const moduleErrors = ref<ModuleErrors>({})
const hasInitializedExpansion = ref(false)
const focusPathHandoffPending = ref(false)
const pageHandoffButton = ref<HTMLButtonElement | null>(null)
const currentPageOutlineHighlightItem = ref<PageOutlineItem | null>(null)

const visualSimOptions = ref<VisualSimPanelOptions>({
  preset: "grayscale",
  intensity: DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET.grayscale,
  intensityByPreset: { ...DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET },
  tunnelRadius: 0.5,
  glareStrength: 0.65,
  floaterDensity: 0.45,
  floaterSpeed: 0.45,
  floaterOpacity: 0.5,
})
const contrastInspectorOptions = ref<ContrastInspectorPanelOptions>({
  directTextOnly: true,
})
const typographyPanelOptions = ref<TypographyToolOptions>({
  textScalePercent: 100,
  maxWidthCh: 65,
  fontFamily: "default",
  lineHeight: 1.5,
  letterSpacingEm: 0.12,
  wordSpacingEm: 0.16,
  paragraphSpacingEm: 2,
  noJustify: false,
  paused: false,
})
const toolActionError = ref<string | null>(null)
const {
  extensionConfigState,
  hydrateExtensionConfig,
  resetExtensionConfig,
  buildConfigExportPayload,
  importConfigFromJsonString,
  markExportDone,
} = useExtensionConfig()
const {
  auditSessionState,
  addAuditEntryFromElement,
  toggleAuditEntryFromElement,
  hydrateAuditSession,
} = useAuditSession()
const configFileInput = ref<HTMLInputElement | null>(null)
const configPanelStyle = computed<Record<string, string>>(() => ({
  "--config-highlight": extensionConfigState.highlightColor,
  "--config-highlight-soft": hexToRgba(extensionConfigState.highlightColor, 0.12),
}))
const isChromeBuild = import.meta.env.BROWSER === "chrome"

function hexToRgba(hex: string, alpha: number): string {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#ffbf47"
  const red = Number.parseInt(normalized.slice(1, 3), 16)
  const green = Number.parseInt(normalized.slice(3, 5), 16)
  const blue = Number.parseInt(normalized.slice(5, 7), 16)
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

function isToolActive(id: ToolId): boolean {
  return tools.value.find((tool) => tool.id === id)?.active ?? false
}

function setModuleExpanded(id: ToolId, expanded: boolean): void {
  expandedModules.value[id] = expanded
}

function toggleModuleExpanded(id: ToolId): void {
  setModuleExpanded(id, !expandedModules.value[id])
}

function collapseAllModules(): void {
  setModuleExpanded("focus-path", false)
  setModuleExpanded("contrast-inspector", false)
  setModuleExpanded("page-outline", false)
  setModuleExpanded("accessible-name-explorer", false)
  setModuleExpanded("typography", false)
  setModuleExpanded("visual-sim", false)
}

function setModuleError(id: ToolId, message: string): void {
  moduleErrors.value[id] = message
}

function clearModuleError(id: ToolId): void {
  delete moduleErrors.value[id]
}

function syncExpandedModules(activeStates: Record<ToolId, boolean>): void {
  if (!hasInitializedExpansion.value) {
    setModuleExpanded("focus-path", activeStates["focus-path"])
    setModuleExpanded("contrast-inspector", activeStates["contrast-inspector"])
    setModuleExpanded("page-outline", activeStates["page-outline"])
    setModuleExpanded("accessible-name-explorer", activeStates["accessible-name-explorer"])
    setModuleExpanded("typography", activeStates.typography)
    setModuleExpanded("visual-sim", activeStates["visual-sim"])
    hasInitializedExpansion.value = true
    return
  }

  if (activeStates["focus-path"]) setModuleExpanded("focus-path", true)
  if (activeStates["contrast-inspector"]) setModuleExpanded("contrast-inspector", true)
  if (activeStates["page-outline"]) setModuleExpanded("page-outline", true)
  if (activeStates["accessible-name-explorer"]) setModuleExpanded("accessible-name-explorer", true)
  if (activeStates.typography) setModuleExpanded("typography", true)
  if (activeStates["visual-sim"]) setModuleExpanded("visual-sim", true)
}

function triggerConfigImport(): void {
  configFileInput.value?.click()
}

function exportConfigFile(): void {
  const payload = buildConfigExportPayload()
  const fileName = `weblantern.config.${new Date().toISOString().slice(0, 10)}.json`
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)

  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)

  markExportDone(fileName)
}

async function onConfigFileSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ""
  if (!file) return

  try {
    const content = await file.text()
    await importConfigFromJsonString(content)
  } catch (error) {
    extensionConfigState.statusMessage =
      error instanceof Error
        ? t("toolPanel.messages.importFailedWithReason", { reason: error.message })
        : t("toolPanel.messages.importFailedUnknown")
  }
}

interface ActiveTabInfo {
  id?: number
  url?: string
  windowId?: number
}

async function getActiveTab(): Promise<ActiveTabInfo | null> {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true })
  return (tabs[0] as ActiveTabInfo | undefined) ?? null
}

function isBlockedUrl(url: string): boolean {
  return (
    url.startsWith("chrome://") ||
    url.startsWith("chrome-extension://") ||
    url.startsWith("edge://") ||
    url.startsWith("about:") ||
    url.startsWith("view-source:") ||
    url.startsWith("devtools://")
  )
}

async function sendCommandToActiveTab(command: UIToContentCommand): Promise<unknown> {
  const currentTab = await getActiveTab()
  const tabId = currentTab?.id
  if (tabId == null) {
    throw new Error("NO_ACTIVE_TAB")
  }

  const activeUrl = currentTab?.url ?? ""
  if (activeUrl && isBlockedUrl(activeUrl)) {
    throw new Error("BLOCKED_URL")
  }

  return sendCommandToContent(tabId, command)
}

function applyToolStates(states: ToolState[]): void {
  const statesById = new Map(states.map((state) => [state.id, state.active]))
  const visualSimState = states.find((state) => state.id === "visual-sim")
  const contrastInspectorState = states.find((state) => state.id === "contrast-inspector")

  focusPathActive.value = statesById.get("focus-path") ?? false

  if (visualSimState?.options) {
    const normalized = normalizeVisualSimOptions(visualSimState.options)
    if (normalized) {
      visualSimOptions.value = normalized
    }
  }

  if (
    contrastInspectorState?.options &&
    typeof contrastInspectorState.options.directTextOnly === "boolean"
  ) {
    contrastInspectorOptions.value.directTextOnly = contrastInspectorState.options.directTextOnly
  }

  const typographyState = states.find((state) => state.id === "typography")
  if (typographyState?.options) {
    typographyPanelOptions.value = normalizeTypographyOptions(typographyState.options)
  }

  for (const tool of tools.value) {
    tool.active = statesById.get(tool.id) ?? false
  }

  syncExpandedModules({
    "focus-path": focusPathActive.value,
    "contrast-inspector": isToolActive("contrast-inspector"),
    "page-outline": isToolActive("page-outline"),
    "accessible-name-explorer": isToolActive("accessible-name-explorer"),
    typography: isToolActive("typography"),
    "visual-sim": isToolActive("visual-sim"),
  })
}

function resetToolStates(): void {
  for (const tool of tools.value) {
    tool.active = false
  }
  focusPathActive.value = false
}

async function syncToolStatesFromActiveTab(): Promise<void> {
  const currentTab = await getActiveTab()
  const tabId = currentTab?.id

  if (tabId == null) {
    resetToolStates()
    return
  }

  const activeUrl = currentTab?.url ?? ""
  if (activeUrl && isBlockedUrl(activeUrl)) {
    resetToolStates()
    return
  }

  try {
    const response = await sendCommandToContent(tabId, {
      type: "TOOL_GET_STATE",
    })

    if (isToolStateSnapshotResult(response)) {
      applyToolStates(response.states as ToolState[])
      toolActionError.value = null
      return
    }

    if (isRuntimeErrorMessage(response)) {
      toolActionError.value = t("toolPanel.errors.updateFailed")
      return
    }
  } catch {
    // Le content script n'est pas disponible sur cet onglet.
  }

  resetToolStates()
}

function onTabActivated(): void {
  void syncToolStatesFromActiveTab()
}

function onTabUpdated(
  _tabId: number,
  changeInfo: { status?: string; url?: string },
): void {
  if (changeInfo.status === "complete" || changeInfo.url) {
    void syncToolStatesFromActiveTab()
  }
}

async function handoffFocusToPage(): Promise<void> {
  const currentTab = await getActiveTab()
  const tabId = currentTab?.id
  if (tabId == null) return

  await browser.tabs.update(tabId, { active: true }).catch(() => undefined)

  if (typeof currentTab?.windowId === "number" && browser.windows?.update) {
    await browser.windows.update(currentTab.windowId, { focused: true }).catch(() => undefined)
  }

  await sendCommandToActiveTab({ type: "FOCUS_HANDOFF_REQUEST", toolId: "focus-path" })
}

function scheduleFocusPathHandoffAttempts(): void {
  focusPathHandoffPending.value = true
  const delays = [0, 80, 180, 360, 720, 1100]

  for (const delay of delays) {
    window.setTimeout(() => {
      if (!focusPathActive.value || !focusPathHandoffPending.value) return
      void handoffFocusToPage().catch(() => undefined)
    }, delay)
  }

  window.setTimeout(() => {
    focusPathHandoffPending.value = false
  }, 1400)
}

async function focusPanelExitButton(): Promise<void> {
  await nextTick()
  await new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve())
  })
  pageHandoffButton.value?.focus({ preventScroll: true })
}

async function handleToggle(id: ToolId, active: boolean): Promise<void> {
  const tool = tools.value.find((entry) => entry.id === id)
  if (!tool) return

  tool.active = active

  try {
    await sendCommandToActiveTab({
      type: active ? "TOOL_START" : "TOOL_STOP",
      toolId: id,
    })

    if (id === "visual-sim" && active) {
      await handleUpdate("visual-sim", visualSimOptions.value)
    }

    if (id === "contrast-inspector" && active) {
      await handleUpdate("contrast-inspector", {
        directTextOnly: contrastInspectorOptions.value.directTextOnly,
        highlightColor: extensionConfigState.highlightColor,
      })
    }

    if (id === "typography" && active) {
      await handleUpdate("typography", typographyPanelOptions.value as Record<string, unknown>)
    }

    clearModuleError(id)
    if (active) {
      setModuleExpanded(id, true)
    } else {
      setModuleExpanded(id, false)
    }
    toolActionError.value = null
  } catch (err) {
    tool.active = !active

    if (err instanceof Error && err.message === "BLOCKED_URL") {
      const message = t("toolPanel.errors.blockedUrl")
      toolActionError.value = message
      setModuleError(id, message)
      return
    }

    if (err instanceof Error && err.message === "NO_ACTIVE_TAB") {
      const message = t("toolPanel.errors.noActiveTab")
      toolActionError.value = message
      setModuleError(id, message)
      return
    }

    const message = t("toolPanel.errors.activateFailed")
    toolActionError.value = message
    setModuleError(id, message)
  }
}

async function activateFocusPath(options: { keepPanelFocus?: boolean } = {}): Promise<void> {
  if (focusPathActive.value) return

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }

  try {
    await sendCommandToActiveTab({ type: "TOOL_START", toolId: "focus-path" })
    resetFocusEvents()
    focusPathActive.value = true
    clearModuleError("focus-path")
    setModuleExpanded("focus-path", true)
    toolActionError.value = null

    void sendCommandToActiveTab({
      type: "TOOL_UPDATE",
      toolId: "focus-path",
      options: {
        highlightColor: extensionConfigState.highlightColor,
        showKeyboardTabInFocusMarkers: extensionConfigState.showKeyboardTabInFocusMarkers,
        uiLocale: resolveLocaleFromPreference(extensionConfigState.language),
      },
    }).catch(() => undefined)

    if (options.keepPanelFocus || isChromeBuild) {
      await handoffFocusToPage().catch(() => undefined)
      focusPathHandoffPending.value = false
      await focusPanelExitButton()
    } else {
      scheduleFocusPathHandoffAttempts()
    }
  } catch (err) {
    focusPathActive.value = false
    focusPathHandoffPending.value = false

    if (err instanceof Error && err.message === "BLOCKED_URL") {
      const message = t("toolPanel.errors.blockedUrl")
      toolActionError.value = message
      setModuleError("focus-path", message)
      return
    }

    if (err instanceof Error && err.message === "NO_ACTIVE_TAB") {
      const message = t("toolPanel.errors.noActiveTab")
      toolActionError.value = message
      setModuleError("focus-path", message)
      return
    }

    const message = t("toolPanel.errors.activateFailed")
    toolActionError.value = message
    setModuleError("focus-path", message)
  }
}

async function startFocusPathFromPanelExit(): Promise<void> {
  if (!focusPathActive.value) {
    await activateFocusPath({ keepPanelFocus: true })
  } else {
    await handoffFocusToPage().catch(() => undefined)
    await focusPanelExitButton()
  }
}

async function deactivateFocusPath(): Promise<void> {
  if (!focusPathActive.value) return

  try {
    await sendCommandToActiveTab({ type: "TOOL_STOP", toolId: "focus-path" })
    focusPathActive.value = false
    focusPathHandoffPending.value = false
    setModuleExpanded("focus-path", false)
    clearModuleError("focus-path")
    toolActionError.value = null
  } catch {
    const message = t("toolPanel.errors.deactivateFailed")
    toolActionError.value = message
    setModuleError("focus-path", message)
  }
}

function onPanelEscapeKeydown(event: KeyboardEvent): void {
  if (!focusPathActive.value) return
  if (event.key !== "Escape") return

  event.preventDefault()
  event.stopPropagation()
  void deactivateFocusPath()
}

async function handleUpdate(
  id: ToolId,
  options: Record<string, unknown>,
): Promise<void> {
  options = {
    ...options,
    uiLocale: resolveLocaleFromPreference(extensionConfigState.language),
  }

  if (id === "visual-sim") {
    const normalized = normalizeVisualSimOptions(options)
    if (normalized) {
      visualSimOptions.value = normalized
      extensionConfigState.visualSimIntensityByPreset = { ...normalized.intensityByPreset }
      options = { ...normalized }
    }
  }

  try {
    await sendCommandToActiveTab({ type: "TOOL_UPDATE", toolId: id, options })
    clearModuleError(id)
    toolActionError.value = null
  } catch (err) {
    console.warn("[weblantern] Impossible d'envoyer UPDATE_TOOL", err)
    const message = t("toolPanel.errors.updateFailed")
    toolActionError.value = message
    setModuleError(id, message)
  }
}

function handleTypographyOptionsUpdate(options: TypographyToolOptions): void {
  typographyPanelOptions.value = {
    ...typographyPanelOptions.value,
    ...options,
  }

  void handleUpdate("typography", typographyPanelOptions.value as Record<string, unknown>)
}

function handleTypographyAction(action: TypographyPanelAction): void {
  if (action === "analyze-overflows") {
    void handleUpdate("typography", {
      ...typographyPanelOptions.value,
      analyzeOverflowsNow: true,
    })
    return
  }

  void handleUpdate("typography", {
    ...typographyPanelOptions.value,
    startElementPick: true,
  })
}

function applyVisualSimDefaultsFromConfig(): void {
  const normalized = normalizeIntensityByPreset(extensionConfigState.visualSimIntensityByPreset)
  const currentPreset = visualSimOptions.value.preset
  visualSimOptions.value = {
    ...visualSimOptions.value,
    intensityByPreset: normalized,
    intensity: isIntensityAdjustablePreset(currentPreset) ? normalized[currentPreset] : 1,
  }
}

function focusEventKey(event: FocusEventRecordedEvent): string {
  return `${event.sequence}|${event.element.selector}`
}

function resetFocusEvents(): void {
  focusEventKeys.clear()
  focusEvents.value = []
}

function appendFocusEvent(event: FocusEventRecordedEvent): void {
  const key = focusEventKey(event)
  if (focusEventKeys.has(key)) {
    const index = focusEvents.value.findIndex((entry) => focusEventKey(entry) === key)
    if (index >= 0) {
      focusEvents.value[index] = event
    }
    return
  }

  focusEventKeys.add(key)
  focusEvents.value.push(event)
}

function onRuntimeMessage(message: unknown): void {
  if (!isContentToUIEvent(message)) return

  if (message.type === "FOCUS_EVENT_RECORDED") {
    appendFocusEvent(message)
    if (message.pageHasFocus !== false) {
      focusPathHandoffPending.value = false
    }
    return
  }

  if (message.type === "TOOL_STOPPED") {
    if (message.toolId === "focus-path") {
      focusPathActive.value = false
      focusPathHandoffPending.value = false
      setModuleExpanded("focus-path", false)
      return
    }

    const tool = tools.value.find((entry) => entry.id === message.toolId)
    if (tool) {
      tool.active = false
      setModuleExpanded(message.toolId, false)
    }
    return
  }

  if (message.type === "TOOL_RESULT_READY") {
    activeView.value = "inspection"

    if (message.toolId === "contrast-inspector") {
      contrastResults.value = message.results
      setModuleExpanded("contrast-inspector", true)
    } else if (message.toolId === "typography") {
      typographyResults.value = message.results
      setModuleExpanded("typography", true)
    }
  }

  if (message.type === "PAGE_OUTLINE_SNAPSHOT_READY") {
    pageOutlineSnapshot.value = message.snapshot
    setModuleExpanded("page-outline", true)
    return
  }

  if (message.type === "ACCESSIBLE_NAME_INSPECTED") {
    accessibleNameInspection.value = message.inspection
    setModuleExpanded("accessible-name-explorer", true)
  }
}

function clearContrastResults(): void {
  contrastResults.value = []
}

function clearTypographyResults(): void {
  typographyResults.value = []
}

function clearPageOutlineSnapshot(): void {
  pageOutlineSnapshot.value = null
}

function clearAccessibleNameInspection(): void {
  accessibleNameInspection.value = null
}

function clearFocusEvents(): void {
  resetFocusEvents()
}

function moduleStatusLabel(status: ModuleStatus): string {
  if (status === "active") return t("toolPanel.moduleStatus.active")
  if (status === "results") return t("toolPanel.moduleStatus.results")
  if (status === "attention") return t("toolPanel.moduleStatus.attention")
  if (status === "error") return t("toolPanel.moduleStatus.error")
  return t("toolPanel.moduleStatus.inactive")
}

function moduleStatusClass(status: ModuleStatus): string {
  if (status === "active") return "text-bg-success"
  if (status === "results") return "text-bg-primary"
  if (status === "attention") return "text-bg-warning"
  if (status === "error") return "text-bg-danger"
  return "text-bg-secondary"
}

function showInspectionStatus(status: ModuleStatus): boolean {
  return status === "results" || status === "attention" || status === "error"
}

const focusSignals = computed<number>(() =>
  focusEvents.value.filter(
    (event) => {
      const keyboardSignal =
        event.focusSignal === "keyboard-return" || event.focusSignal === "keyboard-loop"
      const legacyKeyboardSignal = !event.focusSignal && Boolean(event.keyboardTrapLikely)
      const focusWarning =
        event.focusVisibility.status === "low-contrast" ||
        event.focusVisibility.status === "not-detected" ||
        event.focusVisibility.status === "unknown"
      return focusWarning || !event.isInViewport || keyboardSignal || legacyKeyboardSignal
    },
  ).length,
)

const focusStatus = computed<ModuleStatus>(() => {
  const hasError = Boolean(moduleErrors.value["focus-path"])
  if (hasError) return "error"
  if (focusSignals.value > 0) return "attention"
  if (focusEvents.value.length > 0) return "results"
  if (focusPathActive.value) return "active"
  return "inactive"
})

const focusSummary = computed<string>(() => {
  if (focusPathActive.value) {
    return t("toolPanel.inspection.summaries.focus.active", {
      passes: focusEvents.value.length,
      signals: focusSignals.value,
    })
  }

  if (focusEvents.value.length > 0) {
    return t("toolPanel.inspection.summaries.focus.history", {
      passes: focusEvents.value.length,
      signals: focusSignals.value,
    })
  }

  return t("toolPanel.inspection.summaries.focus.inactive")
})

const contrastSignals = computed<number>(() =>
  contrastResults.value.filter((result) => result.type === "warning" || result.type === "error").length,
)

const latestContrastResult = computed<AnalysisResult | null>(() => {
  const found = [...contrastResults.value].reverse().find((result) => result.contrast)
  return found ?? null
})

const contrastStatus = computed<ModuleStatus>(() => {
  const hasError = Boolean(moduleErrors.value["contrast-inspector"])
  if (hasError) return "error"
  if (contrastSignals.value > 0) return "attention"
  if (contrastResults.value.length > 0) return "results"
  if (isToolActive("contrast-inspector")) return "active"
  return "inactive"
})

const contrastSummary = computed<string>(() => {
  const latest = latestContrastResult.value
  if (latest?.contrast) {
    return t("toolPanel.inspection.summaries.contrast.latest", {
      ratio: typeof latest.contrast.ratio === "number"
        ? latest.contrast.ratio.toFixed(2)
        : t("contrastResults.na"),
      confidence: latest.contrast.confidence
        ? t(`contrastResults.confidence.${latest.contrast.confidence}`)
        : t("contrastResults.na"),
    })
  }

  if (isToolActive("contrast-inspector")) {
    return t("toolPanel.inspection.summaries.contrast.active")
  }

  return t("toolPanel.inspection.summaries.contrast.inactive")
})

const pageOutlineStatus = computed<ModuleStatus>(() => {
  const hasError = Boolean(moduleErrors.value["page-outline"])
  if (hasError) return "error"
  if (pageOutlineHeadingIssueCount.value > 0) return "attention"
  if (pageOutlineSnapshot.value) return "results"
  if (isToolActive("page-outline")) return "active"
  return "inactive"
})

const pageOutlineHeadingIssueCount = computed<number>(() =>
  countHeadingIssues(pageOutlineSnapshot.value?.headings ?? []),
)

const pageOutlineSummary = computed<string>(() => {
  const snapshot = pageOutlineSnapshot.value
  if (snapshot) {
    const count =
      snapshot.landmarks.length +
      snapshot.regions.length +
      snapshot.dialogs.length +
      snapshot.iframes.length +
      snapshot.hiddenZones.length
    if (pageOutlineHeadingIssueCount.value > 0) {
      return t("toolPanel.inspection.summaries.pageOutline.latestWithIssues", {
        headings: countHeadings(snapshot.headings),
        regions: count,
        issues: pageOutlineHeadingIssueCount.value,
      })
    }

    return t("toolPanel.inspection.summaries.pageOutline.latest", {
      headings: countHeadings(snapshot.headings),
      regions: count,
    })
  }

  if (isToolActive("page-outline")) {
    return t("toolPanel.inspection.summaries.pageOutline.active")
  }

  return t("toolPanel.inspection.summaries.pageOutline.inactive")
})

const accessibleNameStatus = computed<ModuleStatus>(() => {
  const hasError = Boolean(moduleErrors.value["accessible-name-explorer"])
  if (hasError) return "error"
  if (accessibleNameInspection.value) return "results"
  if (isToolActive("accessible-name-explorer")) return "active"
  return "inactive"
})

const accessibleNameSummary = computed<string>(() => {
  const inspection = accessibleNameInspection.value
  if (inspection) {
    return t("toolPanel.inspection.summaries.accessibleName.latest", {
      role: inspection.role || t("contrastResults.na"),
      name: inspection.name || t("contrastResults.na"),
    })
  }

  if (isToolActive("accessible-name-explorer")) {
    return t("toolPanel.inspection.summaries.accessibleName.active")
  }

  return t("toolPanel.inspection.summaries.accessibleName.inactive")
})

const typographySignals = computed<number>(() =>
  typographyResults.value.filter((result) => result.type === "warning" || result.type === "error").length,
)

const typographyStatus = computed<ModuleStatus>(() => {
  const hasError = Boolean(moduleErrors.value.typography)
  if (hasError) return "error"
  if (typographySignals.value > 0) return "attention"
  if (typographyResults.value.length > 0) return "results"
  if (isToolActive("typography")) return "active"
  return "inactive"
})

const typographySummary = computed<string>(() => {
  if (typographyResults.value.length > 0) {
    return t("toolPanel.inspection.summaries.typography.latest", {
      count: typographyResults.value.length,
      signals: typographySignals.value,
    })
  }

  if (isToolActive("typography")) {
    return t("toolPanel.inspection.summaries.typography.active")
  }

  return t("toolPanel.inspection.summaries.typography.inactive")
})

const visualSimStatus = computed<ModuleStatus>(() => {
  const hasError = Boolean(moduleErrors.value["visual-sim"])
  if (hasError) return "error"
  if (isToolActive("visual-sim")) return "active"
  return "inactive"
})

function visualPresetLabel(preset: SimPreset): string {
  const keyByPreset: Record<SimPreset, string> = {
    none: "toolPanel.inspection.summaries.visualSim.none",
    grayscale: "visualSim.presets.grayscale",
    protanopia: "visualSim.presets.protanopia",
    deuteranopia: "visualSim.presets.deuteranopia",
    tritanopia: "visualSim.presets.tritanopia",
    "low-contrast": "visualSim.presets.lowContrast",
    blur: "visualSim.presets.blur",
    "tunnel-vision-mouse": "visualSim.presets.tunnelVisionMouse",
    "peripheral-blur-mouse": "visualSim.presets.peripheralBlurMouse",
    glare: "visualSim.presets.glare",
    floaters: "visualSim.presets.floaters",
  }

  const key = keyByPreset[preset]
  return key ? t(key) : t("toolPanel.inspection.summaries.visualSim.none")
}

function setActiveView(view: TopLevelView): void {
  activeView.value = view
}

function countHeadings(items: PageOutlineItem[]): number {
  return items.reduce((count, item) => count + 1 + countHeadings(item.children ?? []), 0)
}

function countHeadingIssues(items: PageOutlineItem[]): number {
  return items.reduce(
    (count, item) =>
      count + (item.headingLevelIssue ? 1 : 0) + countHeadingIssues(item.children ?? []),
    0,
  )
}

function outlineItemToSerializedElement(item: PageOutlineItem): SerializedElement {
  return {
    tagName: item.kind,
    classList: [],
    role: item.role,
    textContent: item.label,
    selector: item.selector,
    rect: {
      top: 0,
      left: 0,
      width: 0,
      height: 0,
      bottom: 0,
      right: 0,
    },
  }
}

function addOutlineItemToAudit(item: PageOutlineItem): void {
  void addAuditEntryFromElement(
    outlineItemToSerializedElement(item),
    t("pageOutline.auditSummary", { label: item.label }),
    item,
  )
  activeView.value = "audit"
}

function highlightOutlineItem(item: PageOutlineItem | null): void {
  currentPageOutlineHighlightItem.value = item
  void sendCommandToActiveTab({
    type: "PAGE_OUTLINE_HIGHLIGHT",
    selector: item?.selector,
    highlightColor: extensionConfigState.highlightColor,
  }).catch(() => undefined)
}

function addAccessibleInspectionToAudit(inspection: AccessibleNameInspection): void {
  void addAuditEntryFromElement(
    inspection.element,
    t("accessibleNameExplorer.auditSummary", {
      role: inspection.role || t("contrastResults.na"),
      name: inspection.name || t("contrastResults.na"),
    }),
    inspection,
    { toolId: "accessible-name-explorer" },
  )
  activeView.value = "audit"
}

function accessibleInspectionSummary(inspection: AccessibleNameInspection): string {
  return t("accessibleNameExplorer.auditSummary", {
    role: inspection.role || t("contrastResults.na"),
    name: inspection.name || t("contrastResults.na"),
  })
}

const accessibleNameEntryInLog = computed(() => {
  if (!accessibleNameInspection.value) return null
  return findAuditEntryForElement(
    auditSessionState,
    accessibleNameInspection.value.element,
    undefined,
    "accessible-name-explorer",
  )
})

async function toggleAccessibleInspectionInAudit(inspection: AccessibleNameInspection): Promise<void> {
  const result = await toggleAuditEntryFromElement(
    inspection.element,
    accessibleInspectionSummary(inspection),
    inspection,
    { toolId: "accessible-name-explorer" },
  )
  if (result.action === "added") {
    activeView.value = "audit"
  }
}

const visualSimSummary = computed<string>(() => {
  const percent = Math.round(visualSimOptions.value.intensity * 100)
  return t("toolPanel.inspection.summaries.visualSim.current", {
    preset: visualPresetLabel(visualSimOptions.value.preset),
    intensity: percent,
  })
})

onMounted(() => {
  browser.runtime.onMessage.addListener(onRuntimeMessage)
  browser.tabs.onActivated.addListener(onTabActivated)
  browser.tabs.onUpdated.addListener(onTabUpdated)
  window.addEventListener("keydown", onPanelEscapeKeydown, true)
  void syncToolStatesFromActiveTab()
  void (async () => {
    await hydrateExtensionConfig()
    await hydrateAuditSession()
    applyInterfaceLanguage(extensionConfigState.language)
    applyVisualSimDefaultsFromConfig()
  })()
})

watch(
  () => extensionConfigState.language,
  (language) => {
    const locale = applyInterfaceLanguage(language)

    if (focusPathActive.value) {
      void sendCommandToActiveTab({
        type: "TOOL_UPDATE",
        toolId: "focus-path",
        options: {
          highlightColor: extensionConfigState.highlightColor,
          showKeyboardTabInFocusMarkers: extensionConfigState.showKeyboardTabInFocusMarkers,
          uiLocale: locale,
        },
      }).catch(() => undefined)
    }

    if (isToolActive("contrast-inspector")) {
      void sendCommandToActiveTab({
        type: "TOOL_UPDATE",
        toolId: "contrast-inspector",
        options: {
          highlightColor: extensionConfigState.highlightColor,
          directTextOnly: contrastInspectorOptions.value.directTextOnly,
          uiLocale: locale,
        },
      }).catch(() => undefined)
    }

    if (isToolActive("page-outline")) {
      void sendCommandToActiveTab({
        type: "TOOL_UPDATE",
        toolId: "page-outline",
        options: {
          uiLocale: locale,
        },
      }).catch(() => undefined)
    }

    if (isToolActive("accessible-name-explorer")) {
      void sendCommandToActiveTab({
        type: "TOOL_UPDATE",
        toolId: "accessible-name-explorer",
        options: {
          uiLocale: locale,
        },
      }).catch(() => undefined)
    }

    if (isToolActive("typography")) {
      void sendCommandToActiveTab({
        type: "TOOL_UPDATE",
        toolId: "typography",
        options: {
          ...typographyPanelOptions.value,
          uiLocale: locale,
        },
      }).catch(() => undefined)
    }

    if (isToolActive("visual-sim")) {
      void sendCommandToActiveTab({
        type: "TOOL_UPDATE",
        toolId: "visual-sim",
        options: {
          ...visualSimOptions.value,
          uiLocale: locale,
        },
      }).catch(() => undefined)
    }
  },
)

watch(
  () => [extensionConfigState.highlightColor, extensionConfigState.showKeyboardTabInFocusMarkers],
  ([color, showKeyboardTabInFocusMarkers]) => {
    if (!focusPathActive.value) return
    void sendCommandToActiveTab({
      type: "TOOL_UPDATE",
      toolId: "focus-path",
      options: {
        highlightColor: color,
        showKeyboardTabInFocusMarkers,
        uiLocale: resolveLocaleFromPreference(extensionConfigState.language),
      },
    }).catch(() => undefined)
  },
)

watch(
  () => extensionConfigState.highlightColor,
  () => {
    if (currentPageOutlineHighlightItem.value) {
      highlightOutlineItem(currentPageOutlineHighlightItem.value)
    }
  },
)

watch(
  () => [extensionConfigState.highlightColor, contrastInspectorOptions.value.directTextOnly],
  ([color, directTextOnly]) => {
    if (!isToolActive("contrast-inspector")) return
    void sendCommandToActiveTab({
      type: "TOOL_UPDATE",
      toolId: "contrast-inspector",
      options: {
        highlightColor: color,
        directTextOnly,
        uiLocale: resolveLocaleFromPreference(extensionConfigState.language),
      },
    }).catch(() => undefined)
  },
)

watch(
  () => extensionConfigState.visualSimIntensityByPreset,
  () => {
    applyVisualSimDefaultsFromConfig()
  },
  { deep: true },
)

onUnmounted(() => {
  highlightOutlineItem(null)
  browser.runtime.onMessage.removeListener(onRuntimeMessage)
  browser.tabs.onActivated.removeListener(onTabActivated)
  browser.tabs.onUpdated.removeListener(onTabUpdated)
  window.removeEventListener("keydown", onPanelEscapeKeydown, true)
})
</script>

<template>
  <div class="tool-panel d-flex flex-column h-100" :style="configPanelStyle">
    <header class="visually-hidden">
      <h1>{{ t("app.name") }}</h1>
    </header>

    <ul class="nav nav-pills px-3 pt-2 gap-2" role="tablist">
      <li class="nav-item" role="presentation">
        <button
          type="button"
          class="nav-link py-1 px-2"
          :class="{ active: activeView === 'home' }"
          role="tab"
          :aria-selected="activeView === 'home'"
          @click="setActiveView('home')"
        >
          {{ t("toolPanel.topNav.home") }}
        </button>
      </li>
      <li class="nav-item" role="presentation">
        <button
          type="button"
          class="nav-link py-1 px-2"
          :class="{ active: activeView === 'inspection' }"
          role="tab"
          :aria-selected="activeView === 'inspection'"
          @click="setActiveView('inspection')"
        >
          {{ t("toolPanel.topNav.inspection") }}
        </button>
      </li>
      <li class="nav-item" role="presentation">
        <button
          type="button"
          class="nav-link py-1 px-2"
          :class="{ active: activeView === 'audit' }"
          role="tab"
          :aria-selected="activeView === 'audit'"
          @click="setActiveView('audit')"
        >
          {{ t("toolPanel.topNav.audit") }}
        </button>
      </li>
      <li class="nav-item ms-auto" role="presentation">
        <button
          type="button"
          class="nav-link py-1 px-2"
          :class="{ active: activeView === 'config' }"
          role="tab"
          :aria-selected="activeView === 'config'"
          @click="setActiveView('config')"
        >
          {{ t("toolPanel.topNav.options") }}
        </button>
      </li>
    </ul>

    <div class="panel-scroll flex-grow-1 overflow-auto px-3 py-2 my-3">
      <div v-if="toolActionError" class="alert alert-warning py-2 px-2 small" role="alert">
        {{ toolActionError }}
      </div>

      <div v-if="activeView === 'home'">
        <h2 class="fs-6 fw-semibold mb-2">{{ t("toolPanel.home.title") }}</h2>
        <p class="small text-body-secondary mb-2">
          {{ t("toolPanel.home.description1") }}
        </p>
        <p class="small text-body-secondary mb-0">
          {{ t("toolPanel.home.description2") }}
        </p>
      </div>

      <div v-else-if="activeView === 'inspection'">
        <div class="d-flex justify-content-between align-items-center mb-2 gap-2">
          <h2 class="fs-6 fw-semibold mb-0">{{ t("toolPanel.inspection.title") }}</h2>
          <button class="btn btn-sm btn-outline-secondary" @click="collapseAllModules">
            {{ t("toolPanel.inspection.collapseAll") }}
          </button>
        </div>

        <p class="small text-body-secondary mb-3">{{ t("toolPanel.inspection.subtitle") }}</p>

        <div class="inspection-sections mb-3">
          <section class="inspection-section">
            <header class="inspection-section-header">
              <h3 class="inspection-section-title">{{ t("toolPanel.inspection.sections.validations.title") }}</h3>
              <p class="inspection-section-description">
                {{ t("toolPanel.inspection.sections.validations.description") }}
              </p>
            </header>

            <div class="list-group inspection-modules">

        <section
          class="list-group-item inspection-module"
          :class="{ 'list-group-item-active': focusPathActive }"
          :data-status="focusStatus"
        >
          <header class="inspection-module-header px-2 py-2">
            <div class="form-check form-switch inspection-switch-wrap mb-0">
              <input
                id="module-check-focus"
                class="form-check-input inspection-module-switch"
                type="checkbox"
                role="switch"
                :checked="focusPathActive"
                :aria-checked="focusPathActive"
                aria-labelledby="module-title-focus"
                @change="focusPathActive ? deactivateFocusPath() : activateFocusPath()"
              />
            </div>

            <div class="inspection-module-headline">
              <div class="inspection-title-row">
                <h4 id="module-title-focus" class="fs-6 fw-semibold mb-0">{{ t("toolPanel.tabs.focus") }}</h4>
                <span class="badge rounded-pill inspection-intent-chip">
                  {{ t("toolPanel.inspection.intents.validation") }}
                </span>
                <span class="badge rounded-pill inspection-intent-chip">
                  {{ t("toolPanel.inspection.intents.remediationExplore") }}
                </span>
              </div>
              <p class="small text-body-secondary mb-0 text-truncate">{{ focusSummary }}</p>
            </div>

            <span v-if="showInspectionStatus(focusStatus)" class="badge rounded-pill inspection-status-chip" :class="moduleStatusClass(focusStatus)">
              {{ moduleStatusLabel(focusStatus) }}
            </span>

            <button
              type="button"
              class="btn btn-sm inspection-module-chevron"
              aria-labelledby="module-title-focus"
              :aria-expanded="expandedModules['focus-path']"
              aria-controls="module-body-focus"
              @click="toggleModuleExpanded('focus-path')"
            >
              <i class="bi" :class="expandedModules['focus-path'] ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true" />
            </button>
          </header>

          <div v-show="expandedModules['focus-path']" id="module-body-focus" class="inspection-module-body px-2 pb-2">
            <div v-if="focusPathActive" class="alert alert-info py-2 px-2 mb-2 small" role="status">
              {{ t("toolPanel.focus.helpPrefix") }} <kbd>Tab</kbd> {{ t("toolPanel.focus.helpOr") }}
              <kbd>Shift</kbd>+<kbd>Tab</kbd> {{ t("toolPanel.focus.helpSuffix") }} <kbd>Esc</kbd>
              {{ t("toolPanel.focus.helpEnd") }}
            </div>

            <div class="d-flex align-items-center gap-2 mb-2 flex-wrap">
              <button
                v-if="!focusPathActive"
                class="btn btn-sm btn-primary"
                @click="activateFocusPath()"
              >
                {{ t("toolPanel.focus.startTracking") }}
              </button>
              <button
                v-else
                class="btn btn-sm btn-outline-secondary"
                @click="deactivateFocusPath"
              >
                {{ t("toolPanel.focus.stopTracking") }}
              </button>
              <button
                class="btn btn-sm btn-outline-secondary"
                :disabled="focusEvents.length === 0"
                @click="clearFocusEvents"
              >
                {{ t("common.actions.clear") }}
              </button>
            </div>

            <div
              v-if="focusEvents.length === 0"
              class="text-body-secondary text-center py-4 small"
            >
              {{ t("toolPanel.focus.empty") }}
            </div>

            <FocusPathResults v-else :events="focusEvents" />
          </div>
        </section>

        <section
          class="list-group-item inspection-module"
          :class="{ 'list-group-item-active': isToolActive('contrast-inspector') }"
          :data-status="contrastStatus"
        >
          <header class="inspection-module-header px-2 py-2">
            <div class="form-check form-switch inspection-switch-wrap mb-0">
              <input
                id="module-check-contrast"
                class="form-check-input inspection-module-switch"
                type="checkbox"
                role="switch"
                :checked="isToolActive('contrast-inspector')"
                :aria-checked="isToolActive('contrast-inspector')"
                aria-labelledby="module-title-contrast"
                @change="handleToggle('contrast-inspector', !isToolActive('contrast-inspector'))"
              />
            </div>

            <div class="inspection-module-headline">
              <div class="inspection-title-row">
                <h4 id="module-title-contrast" class="fs-6 fw-semibold mb-0">{{ t("toolPanel.tabs.contrast") }}</h4>
                <span class="badge rounded-pill inspection-intent-chip">
                  {{ t("toolPanel.inspection.intents.validation") }}
                </span>
              </div>
              <p class="small text-body-secondary mb-0 text-truncate">{{ contrastSummary }}</p>
            </div>

            <span v-if="showInspectionStatus(contrastStatus)" class="badge rounded-pill inspection-status-chip" :class="moduleStatusClass(contrastStatus)">
              {{ moduleStatusLabel(contrastStatus) }}
            </span>

            <button
              type="button"
              class="btn btn-sm inspection-module-chevron"
              aria-labelledby="module-title-contrast"
              :aria-expanded="expandedModules['contrast-inspector']"
              aria-controls="module-body-contrast"
              @click="toggleModuleExpanded('contrast-inspector')"
            >
              <i class="bi" :class="expandedModules['contrast-inspector'] ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true" />
            </button>
          </header>

          <div
            v-show="expandedModules['contrast-inspector']"
            id="module-body-contrast"
            class="inspection-module-body px-2 pb-2"
          >
            <p class="small text-body-secondary mb-2">{{ t("toolPanel.contrast.description") }}</p>

            <div class="form-check form-switch mb-0">
              <input
                id="contrast-direct-text-only"
                v-model="contrastInspectorOptions.directTextOnly"
                class="form-check-input"
                type="checkbox"
              />
              <label class="form-check-label small" for="contrast-direct-text-only">
                {{ t("toolPanel.contrast.directTextOnlyLabel") }}
              </label>
            </div>
            <p class="small text-body-secondary mt-n1 mb-2">
              {{ t("toolPanel.contrast.directTextOnlyHelp") }}
            </p>

            <div class="d-flex justify-content-end mb-2">
              <button
                class="btn btn-sm btn-outline-secondary py-0"
                :disabled="contrastResults.length === 0"
                @click="clearContrastResults"
              >
                {{ t("common.actions.clear") }}
              </button>
            </div>

            <div
              v-if="contrastResults.length === 0"
              class="text-body-secondary text-center py-4 small"
            >
              {{ t("toolPanel.contrast.empty") }}
            </div>

            <ContrastResults v-else :results="contrastResults" />
          </div>
        </section>

        <section
          class="list-group-item inspection-module"
          :class="{ 'list-group-item-active': isToolActive('page-outline') }"
          :data-status="pageOutlineStatus"
        >
          <header class="inspection-module-header px-2 py-2">
            <div class="form-check form-switch inspection-switch-wrap mb-0">
              <input
                id="module-check-page-outline"
                class="form-check-input inspection-module-switch"
                type="checkbox"
                role="switch"
                :checked="isToolActive('page-outline')"
                :aria-checked="isToolActive('page-outline')"
                aria-labelledby="module-title-page-outline"
                @change="handleToggle('page-outline', !isToolActive('page-outline'))"
              />
            </div>

            <div class="inspection-module-headline">
              <div class="inspection-title-row">
                <h4 id="module-title-page-outline" class="fs-6 fw-semibold mb-0">{{ t("toolPanel.tabs.pageOutline") }}</h4>
                <span class="badge rounded-pill inspection-intent-chip">
                  {{ t("toolPanel.inspection.intents.validation") }}
                </span>
              </div>
              <p class="small text-body-secondary mb-0 text-truncate">{{ pageOutlineSummary }}</p>
            </div>

            <span v-if="showInspectionStatus(pageOutlineStatus)" class="badge rounded-pill inspection-status-chip" :class="moduleStatusClass(pageOutlineStatus)">
              {{ moduleStatusLabel(pageOutlineStatus) }}
            </span>

            <button
              type="button"
              class="btn btn-sm inspection-module-chevron"
              aria-labelledby="module-title-page-outline"
              :aria-expanded="expandedModules['page-outline']"
              aria-controls="module-body-page-outline"
              @click="toggleModuleExpanded('page-outline')"
            >
              <i class="bi" :class="expandedModules['page-outline'] ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true" />
            </button>
          </header>

          <div
            v-show="expandedModules['page-outline']"
            id="module-body-page-outline"
            class="inspection-module-body px-2 pb-2"
          >
            <p class="small text-body-secondary mb-2">{{ t("toolPanel.pageOutline.description") }}</p>
            <div class="d-flex justify-content-end gap-2 mb-2">
              <button
                class="btn btn-sm btn-outline-secondary py-0"
                :disabled="!isToolActive('page-outline')"
                @click="handleUpdate('page-outline', { refresh: true })"
              >
                {{ t("toolPanel.pageOutline.refresh") }}
              </button>
              <button
                class="btn btn-sm btn-outline-secondary py-0"
                :disabled="!pageOutlineSnapshot"
                @click="clearPageOutlineSnapshot"
              >
                {{ t("common.actions.clear") }}
              </button>
            </div>

            <PageOutlineResults
              :snapshot="pageOutlineSnapshot"
              @add-item="addOutlineItemToAudit"
              @highlight-item="highlightOutlineItem"
            />
          </div>
        </section>

        <section
          class="list-group-item inspection-module"
          :class="{ 'list-group-item-active': isToolActive('accessible-name-explorer') }"
          :data-status="accessibleNameStatus"
        >
          <header class="inspection-module-header px-2 py-2">
            <div class="form-check form-switch inspection-switch-wrap mb-0">
              <input
                id="module-check-accessible-name"
                class="form-check-input inspection-module-switch"
                type="checkbox"
                role="switch"
                :checked="isToolActive('accessible-name-explorer')"
                :aria-checked="isToolActive('accessible-name-explorer')"
                aria-labelledby="module-title-accessible-name"
                @change="handleToggle('accessible-name-explorer', !isToolActive('accessible-name-explorer'))"
              />
            </div>

            <div class="inspection-module-headline">
              <div class="inspection-title-row">
                <h4 id="module-title-accessible-name" class="fs-6 fw-semibold mb-0">{{ t("toolPanel.tabs.accessibleName") }}</h4>
                <span class="badge rounded-pill inspection-intent-chip">
                  {{ t("toolPanel.inspection.intents.validation") }}
                </span>
              </div>
              <p class="small text-body-secondary mb-0 text-truncate">{{ accessibleNameSummary }}</p>
            </div>

            <span v-if="showInspectionStatus(accessibleNameStatus)" class="badge rounded-pill inspection-status-chip" :class="moduleStatusClass(accessibleNameStatus)">
              {{ moduleStatusLabel(accessibleNameStatus) }}
            </span>

            <button
              type="button"
              class="btn btn-sm inspection-module-chevron"
              aria-labelledby="module-title-accessible-name"
              :aria-expanded="expandedModules['accessible-name-explorer']"
              aria-controls="module-body-accessible-name"
              @click="toggleModuleExpanded('accessible-name-explorer')"
            >
              <i class="bi" :class="expandedModules['accessible-name-explorer'] ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true" />
            </button>
          </header>

          <div
            v-show="expandedModules['accessible-name-explorer']"
            id="module-body-accessible-name"
            class="inspection-module-body px-2 pb-2"
          >
            <p class="small text-body-secondary mb-2">{{ t("toolPanel.accessibleName.description") }}</p>
            <div class="d-flex justify-content-end mb-2">
              <button
                class="btn btn-sm btn-outline-secondary py-0"
                :disabled="!accessibleNameInspection"
                @click="clearAccessibleNameInspection"
              >
                {{ t("common.actions.clear") }}
              </button>
            </div>

            <AccessibleNameResults
              :inspection="accessibleNameInspection"
              :in-log="Boolean(accessibleNameEntryInLog)"
              @toggle-inspection="toggleAccessibleInspectionInAudit"
            />
          </div>
        </section>

            </div>
          </section>

          <section class="inspection-section">
            <header class="inspection-section-header">
              <h3 class="inspection-section-title">{{ t("toolPanel.inspection.sections.remediations.title") }}</h3>
              <p class="inspection-section-description">
                {{ t("toolPanel.inspection.sections.remediations.description") }}
              </p>
            </header>

            <div class="list-group inspection-modules">

        <section
          class="list-group-item inspection-module"
          :class="{ 'list-group-item-active': isToolActive('typography') }"
          :data-status="typographyStatus"
        >
          <header class="inspection-module-header px-2 py-2">
            <div class="form-check form-switch inspection-switch-wrap mb-0">
              <input
                id="module-check-typography"
                class="form-check-input inspection-module-switch"
                type="checkbox"
                role="switch"
                :checked="isToolActive('typography')"
                :aria-checked="isToolActive('typography')"
                aria-labelledby="module-title-typography"
                @change="handleToggle('typography', !isToolActive('typography'))"
              />
            </div>

            <div class="inspection-module-headline">
              <div class="inspection-title-row">
                <h4 id="module-title-typography" class="fs-6 fw-semibold mb-0">{{ t("toolPanel.tabs.typography") }}</h4>
                <span class="badge rounded-pill inspection-intent-chip">
                  {{ t("toolPanel.inspection.intents.validation") }}
                </span>
                <span class="badge rounded-pill inspection-intent-chip">
                  {{ t("toolPanel.inspection.intents.experimentation") }}
                </span>
              </div>
              <p class="small text-body-secondary mb-0 text-truncate">{{ typographySummary }}</p>
            </div>

            <span v-if="showInspectionStatus(typographyStatus)" class="badge rounded-pill inspection-status-chip" :class="moduleStatusClass(typographyStatus)">
              {{ moduleStatusLabel(typographyStatus) }}
            </span>

            <button
              type="button"
              class="btn btn-sm inspection-module-chevron"
              aria-labelledby="module-title-typography"
              :aria-expanded="expandedModules.typography"
              aria-controls="module-body-typography"
              @click="toggleModuleExpanded('typography')"
            >
              <i class="bi" :class="expandedModules.typography ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true" />
            </button>
          </header>

          <div
            v-show="expandedModules.typography"
            id="module-body-typography"
            class="inspection-module-body px-2 pb-2"
          >
            <p class="small text-body-secondary mb-2">{{ t("toolPanel.typography.description") }}</p>

            <TypographyOptions
              v-if="isToolActive('typography')"
              :initial-options="typographyPanelOptions"
              @update="handleTypographyOptionsUpdate"
              @action="handleTypographyAction"
            />

            <div class="d-flex justify-content-end mb-2">
              <button
                class="btn btn-sm btn-outline-secondary py-0"
                :disabled="typographyResults.length === 0"
                @click="clearTypographyResults"
              >
                {{ t("common.actions.clear") }}
              </button>
            </div>

            <div
              v-if="typographyResults.length === 0"
              class="text-body-secondary text-center py-4 small"
            >
              {{ t("toolPanel.typography.empty") }}
            </div>

            <TypographyResults v-else :results="typographyResults" />
          </div>
        </section>

            </div>
          </section>

          <section class="inspection-section">
            <header class="inspection-section-header">
              <h3 class="inspection-section-title">{{ t("toolPanel.inspection.sections.simulations.title") }}</h3>
              <p class="inspection-section-description">
                {{ t("toolPanel.inspection.sections.simulations.description") }}
              </p>
            </header>

            <div class="list-group inspection-modules">

        <section
          class="list-group-item inspection-module"
          :class="{ 'list-group-item-active': isToolActive('visual-sim') }"
          :data-status="visualSimStatus"
        >
          <header class="inspection-module-header px-2 py-2">
            <div class="form-check form-switch inspection-switch-wrap mb-0">
              <input
                id="module-check-visual-sim"
                class="form-check-input inspection-module-switch"
                type="checkbox"
                role="switch"
                :checked="isToolActive('visual-sim')"
                :aria-checked="isToolActive('visual-sim')"
                aria-labelledby="module-title-visual-sim"
                @change="handleToggle('visual-sim', !isToolActive('visual-sim'))"
              />
            </div>

            <div class="inspection-module-headline">
              <div class="inspection-title-row">
                <h4 id="module-title-visual-sim" class="fs-6 fw-semibold mb-0">{{ t("toolPanel.tabs.visualSim") }}</h4>
                <span class="badge rounded-pill inspection-intent-chip">
                  {{ t("toolPanel.inspection.intents.simulation") }}
                </span>
              </div>
              <p class="small text-body-secondary mb-0 text-truncate">{{ visualSimSummary }}</p>
            </div>

            <span v-if="showInspectionStatus(visualSimStatus)" class="badge rounded-pill inspection-status-chip" :class="moduleStatusClass(visualSimStatus)">
              {{ moduleStatusLabel(visualSimStatus) }}
            </span>

            <button
              type="button"
              class="btn btn-sm inspection-module-chevron"
              aria-labelledby="module-title-visual-sim"
              :aria-expanded="expandedModules['visual-sim']"
              aria-controls="module-body-visual-sim"
              @click="toggleModuleExpanded('visual-sim')"
            >
              <i class="bi" :class="expandedModules['visual-sim'] ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true" />
            </button>
          </header>

          <div
            v-show="expandedModules['visual-sim']"
            id="module-body-visual-sim"
            class="inspection-module-body px-2 pb-2"
          >
            <p class="small text-body-secondary mb-2">{{ t("toolPanel.visualSim.description") }}</p>

            <VisualSimOptions
              v-if="isToolActive('visual-sim')"
              :initial-options="visualSimOptions"
              @update="(opts) => handleUpdate('visual-sim', opts)"
            />

            <div v-else class="text-body-secondary text-center py-4 small">
              {{ t("toolPanel.visualSim.empty") }}
            </div>
          </div>
        </section>

            </div>
          </section>
        </div>
      </div>

      <AuditPanel v-else-if="activeView === 'audit'" />

      <div v-else class="config-mockup">
        <input
          ref="configFileInput"
          type="file"
          class="visually-hidden"
          accept="application/json,.json"
          @change="onConfigFileSelected"
        />
        <div class="config-hero mb-3 p-3 rounded-3">
          <h2 class="fs-6 fw-semibold mb-1">{{ t("toolPanel.config.title") }}</h2>
          <p class="small mb-0 text-body-secondary">
            {{ t("toolPanel.config.interfaceDescription") }}
          </p>
        </div>

        <section class="card border-0 shadow-sm mb-3">
          <div class="card-body py-3 px-3">

            <div class="mb-3">
              <label class="form-label small fw-semibold mb-1" for="config-language">
                {{ t("toolPanel.config.languageLabel") }}
              </label>
              <select id="config-language" v-model="extensionConfigState.language" class="form-select form-select-sm">
                <option value="auto">{{ t("toolPanel.config.languageAuto") }}</option>
                <option value="fr">{{ t("toolPanel.config.languageFr") }}</option>
                <option value="en">{{ t("toolPanel.config.languageEn") }}</option>
                <option value="es" disabled>{{ t("toolPanel.config.languageEsSoon") }}</option>
                <option value="de" disabled>{{ t("toolPanel.config.languageDeSoon") }}</option>
              </select>
            </div>

            <div class="mb-0">
              <label class="form-label small fw-semibold mb-1" for="config-density">
                {{ t("toolPanel.config.densityLabel") }}
              </label>
              <div class="btn-group w-100" role="group" :aria-label="t('toolPanel.config.densityAria')">
                <input
                  id="density-compact"
                  v-model="extensionConfigState.density"
                  type="radio"
                  class="btn-check"
                  value="compact"
                  name="density"
                />
                <label class="btn btn-outline-secondary btn-sm" for="density-compact">{{ t("toolPanel.config.densityCompact") }}</label>

                <input
                  id="density-comfortable"
                  v-model="extensionConfigState.density"
                  type="radio"
                  class="btn-check"
                  value="comfortable"
                  name="density"
                />
                <label class="btn btn-outline-secondary btn-sm" for="density-comfortable">
                  {{ t("toolPanel.config.densityComfort") }}
                </label>

                <input
                  id="density-large"
                  v-model="extensionConfigState.density"
                  type="radio"
                  class="btn-check"
                  value="large"
                  name="density"
                />
                <label class="btn btn-outline-secondary btn-sm" for="density-large">{{ t("toolPanel.config.densityLarge") }}</label>
              </div>
            </div>
          </div>
        </section>

        <section class="card border-0 shadow-sm mb-3">
          <div class="card-body py-3 px-3">
            <h3 class="fs-6 fw-semibold mb-1">{{ t("toolPanel.config.highlightsTitle") }}</h3>
            <p class="small text-body-secondary mb-3">
              {{ t("toolPanel.config.highlightsDescription") }}
            </p>

            <div class="d-flex align-items-center gap-2 mb-2">
              <input
                v-model="extensionConfigState.highlightColor"
                class="form-control form-control-color"
                type="color"
                :title="t('toolPanel.config.pickColor')"
                :aria-label="t('toolPanel.config.highlightColorAria')"
              />
              <input
                v-model="extensionConfigState.highlightColor"
                type="text"
                class="form-control form-control-sm font-monospace"
                :aria-label="t('toolPanel.config.hexColorAria')"
              />
            </div>

            <div class="d-flex align-items-center gap-2 flex-wrap">
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #5c5c5c"
                @click="extensionConfigState.highlightColor = '#5c5c5c'"
              >
                {{ t("toolPanel.config.colorGray") }}
              </button>
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #fb18f4"
                @click="extensionConfigState.highlightColor = '#fb18f4'"
              >
                {{ t("toolPanel.config.colorPink") }}
              </button>
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #f5bf47"
                @click="extensionConfigState.highlightColor = '#f5bf47'"
              >
                {{ t("toolPanel.config.colorAmber") }}
              </button>
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #00a88e"
                @click="extensionConfigState.highlightColor = '#00a88e'"
              >
                {{ t("toolPanel.config.colorTurquoise") }}
              </button>
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #2f80ed"
                @click="extensionConfigState.highlightColor = '#2f80ed'"
              >
                {{ t("toolPanel.config.colorOcean") }}
              </button>
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #d64550"
                @click="extensionConfigState.highlightColor = '#d64550'"
              >
                {{ t("toolPanel.config.colorCoral") }}
              </button>
            </div>

            <div class="mt-3 p-2 rounded-2 config-preview">
              <div class="small fw-semibold mb-1">{{ t("toolPanel.config.previewTitle") }}</div>
              <div class="small text-body-secondary">
                {{ t("toolPanel.config.previewLine", {
                  language: extensionConfigState.language,
                  density: extensionConfigState.density,
                  color: extensionConfigState.highlightColor,
                }) }}
              </div>
            </div>

            <div class="form-check form-switch mt-3 mb-0">
              <input
                id="config-focus-tab-icon"
                v-model="extensionConfigState.showKeyboardTabInFocusMarkers"
                class="form-check-input"
                type="checkbox"
              />
              <label class="form-check-label small" for="config-focus-tab-icon">
                {{ t("toolPanel.config.showKeyboardTab") }}
              </label>
            </div>
          </div>
        </section>

        <section class="card border-0 shadow-sm mb-3">
          <div class="card-body py-3 px-3">
            <h3 class="fs-6 fw-semibold mb-1">{{ t("toolPanel.config.fileTitle") }}</h3>
            <p class="small text-body-secondary mb-3">
              {{ t("toolPanel.config.fileDescription") }}
            </p>

            <div class="d-flex gap-2 flex-wrap mb-2">
              <button class="btn btn-sm btn-primary" @click="exportConfigFile">
                {{ t("toolPanel.config.exportConfig") }}
              </button>
              <button class="btn btn-sm btn-outline-secondary" @click="triggerConfigImport">
                {{ t("toolPanel.config.loadFile") }}
              </button>
              <button class="btn btn-sm btn-outline-danger" @click="resetExtensionConfig">
                {{ t("common.actions.reset") }}
              </button>
            </div>

            <p class="small text-body-secondary mb-0">{{ extensionConfigState.statusMessage }}</p>
          </div>
        </section>

        <section class="card border-0 shadow-sm mb-3">
          <div class="card-body py-3 px-3">
            <h3 class="fs-6 fw-semibold mb-2">{{ t("toolPanel.config.advancedTitle") }}</h3>
            <div class="form-check form-switch mb-2">
              <input
                id="config-autosave"
                v-model="extensionConfigState.autosave"
                class="form-check-input"
                type="checkbox"
              />
              <label class="form-check-label small" for="config-autosave">
                {{ t("toolPanel.config.autosave") }}
              </label>
            </div>
          </div>
        </section>

        <section class="card border-0 shadow-sm mb-3">
          <div class="card-body py-3 px-3">
            <h3 class="fs-6 fw-semibold mb-1">{{ t("toolPanel.config.privacyTitle") }}</h3>
            <p class="small text-body-secondary mb-2">
              {{ t("toolPanel.config.privacyNotice") }}
            </p>
            <a
              class="small"
              href="https://net-fret-sec.github.io/weblantern/privacy/"
              target="_blank"
              rel="noopener noreferrer"
            >
              {{ t("toolPanel.config.privacyLink") }}
              <span aria-hidden="true">↗</span>
            </a>
          </div>
        </section>
      </div>
    </div>

  </div>
</template>

<style scoped>
.tool-panel {
  --config-highlight: #ffbf47;
}

.panel-exit-footer {
  flex: 0 0 auto;
  border-top: 1px solid var(--bs-border-color);
  background: var(--bs-body-bg);
  box-shadow: 0 -0.35rem 0.8rem rgba(0, 0, 0, 0.04);
}

.panel-scroll {
  min-height: 0;
}

.panel-exit-help {
  color: var(--bs-secondary-color);
  font-size: 0.75rem;
  line-height: 1.35;
}

.inspection-sections {
  display: grid;
  gap: 1rem;
}

.inspection-section-header {
  margin-bottom: 0.45rem;
}

.inspection-section-title {
  margin: 0 0 0.1rem;
  font-size: 0.95rem;
  font-weight: 700;
}

.inspection-section-description {
  margin: 0;
  color: var(--bs-secondary-color);
  font-size: 0.8125rem;
  line-height: 1.35;
}

.inspection-modules {
  border-radius: 0.75rem;
  overflow: hidden;
  --bs-list-group-active-bg: var(--bs-primary-bg-subtle);
  --bs-list-group-active-color: var(--bs-body-color);
  --bs-list-group-active-border-color: var(--bs-primary-border-subtle);
}

.inspection-module {
  padding: 0;
  border-color: var(--bs-list-group-border-color);
  background: var(--bs-list-group-bg);
  border-left-width: 3px;
  border-left-style: solid;
  border-left-color: var(--bs-list-group-border-color);
  transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}

.inspection-module.list-group-item + .inspection-module.list-group-item {
  border-top-width: 1px;
}

.inspection-module:hover {
  background: var(--bs-tertiary-bg);
}

.inspection-module:focus-within {
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--bs-primary) 35%, transparent);
}

.inspection-module.list-group-item-active {
  color: var(--bs-list-group-active-color);
  background: var(--bs-list-group-active-bg);
  border-color: var(--bs-list-group-active-border-color);
  border-left-color: var(--bs-list-group-active-border-color);
}

.inspection-module.list-group-item-active .text-body-secondary {
  color: var(--bs-secondary-color) !important;
}

.inspection-module[data-status="results"] {
  border-left-color: color-mix(in srgb, var(--bs-primary) 55%, var(--bs-border-color));
}

.inspection-module[data-status="attention"] {
  border-left-color: color-mix(in srgb, var(--bs-warning) 62%, var(--bs-border-color));
}

.inspection-module[data-status="error"] {
  border-left-color: color-mix(in srgb, var(--bs-danger) 62%, var(--bs-border-color));
}

.inspection-module-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.75rem;
  padding-left: 0.9rem !important;
  padding-right: 0.75rem !important;
}

.inspection-module-headline {
  min-width: 0;
}

.inspection-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.3rem 0.4rem;
  min-width: 0;
}

.inspection-intent-chip {
  max-width: 100%;
  white-space: normal;
  text-align: left;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--bs-secondary-color);
  background: var(--bs-tertiary-bg);
  border: 1px solid var(--bs-border-color);
}

.inspection-switch-wrap {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  min-width: 2.7rem;
  padding-left: 0;
  margin-left: 0.15rem;
}

.inspection-module-switch {
  width: 2.75rem;
  height: 1.5rem;
  margin: 0;
  cursor: pointer;
}

.inspection-switch-wrap .inspection-module-switch {
  float: none;
  margin-left: 0;
}

.inspection-module-switch:checked {
  background-color: var(--bs-primary);
  border-color: var(--bs-primary);
}

.inspection-status-chip {
  font-size: 0.75rem;
}

.inspection-module-chevron {
  width: 1.9rem;
  height: 1.9rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid var(--bs-border-color);
  background: var(--bs-tertiary-bg);
  color: var(--bs-body-color);
}

.inspection-module-chevron:hover,
.inspection-module-chevron:focus-visible {
  border-color: var(--bs-primary-border-subtle);
  background: var(--bs-primary-bg-subtle);
  color: var(--bs-body-color);
}

.inspection-module-body {
  border-top: 1px solid color-mix(in srgb, var(--bs-border-color) 75%, transparent);
  padding-left: 0.9rem !important;
  padding-right: 0.75rem !important;
}

.config-mockup .card {
  border-left: 3px solid color-mix(in srgb, var(--config-highlight) 55%, transparent);
}

.config-hero {
  background:
    radial-gradient(70% 140% at 0% 0%, color-mix(in srgb, var(--config-highlight) 20%, transparent), transparent),
    radial-gradient(90% 120% at 100% 100%, color-mix(in srgb, var(--bs-info) 12%, transparent), transparent),
    var(--bs-tertiary-bg);
  border: 1px solid color-mix(in srgb, var(--config-highlight) 32%, var(--bs-border-color));
}

.preset-chip {
  border: 1px solid color-mix(in srgb, var(--chip) 40%, var(--bs-border-color));
  background: color-mix(in srgb, var(--chip) 18%, var(--bs-body-bg));
  color: color-mix(in srgb, var(--chip) 40%, var(--bs-body-color));
}

.preset-chip:hover,
.preset-chip:focus-visible {
  border-color: color-mix(in srgb, var(--chip) 65%, var(--bs-border-color));
  background: color-mix(in srgb, var(--chip) 26%, var(--bs-body-bg));
}

.config-preview {
  background: color-mix(in srgb, var(--config-highlight) 10%, transparent);
  border: 1px dashed color-mix(in srgb, var(--config-highlight) 38%, var(--bs-border-color));
}

@media (max-width: 520px) {
  .inspection-module-header {
    grid-template-columns: auto minmax(0, 1fr) auto;
    padding-left: 0.7rem !important;
    padding-right: 0.55rem !important;
  }

  .inspection-module-body {
    padding-left: 0.7rem !important;
    padding-right: 0.55rem !important;
  }

  .inspection-switch-wrap {
    grid-row: 1 / span 2;
  }

  .inspection-status-chip {
    grid-column: 2 / 3;
    justify-self: start;
  }

  .inspection-module-chevron {
    grid-row: 1 / span 2;
  }
}
</style>
