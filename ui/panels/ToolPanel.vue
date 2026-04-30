<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useI18n } from "vue-i18n"
import type { ToolId, ToolState, AnalysisResult } from "../../shared/types"
import type { UIMessage, FocusEventMessage } from "../../shared/messages"
import type {
  SimPreset,
  VisualSimIntensityByPreset,
  IntensityAdjustableSimPreset,
} from "../../tools/visual-sim/index"
import VisualSimOptions from "./options/VisualSimOptions.vue"
import TypographyOptions from "./options/TypographyOptions.vue"
import FocusPathResults from "./results/FocusPathResults.vue"
import ContrastResults from "./results/ContrastResults.vue"
import TypographyResults from "./results/TypographyResults.vue"
import { useExtensionConfig } from "../state/extensionConfig"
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
  if (typeof preset !== "string") return null
  const intensityByPreset = normalizeIntensityByPreset(options.intensityByPreset)
  const isAdjustable = isIntensityAdjustablePreset(preset as SimPreset)
  const intensity = clamp01(
    options.intensity,
    isAdjustable ? intensityByPreset[preset as IntensityAdjustableSimPreset] : 1,
  )
  if (isAdjustable) {
    intensityByPreset[preset as IntensityAdjustableSimPreset] = intensity
  }

  return {
    preset: preset as SimPreset,
    intensity,
    intensityByPreset,
    tunnelRadius: clamp01(options.tunnelRadius, 0.5),
    glareStrength: clamp01(options.glareStrength, 0.65),
    floaterDensity: clamp01(options.floaterDensity, 0.45),
    floaterSpeed: clamp01(options.floaterSpeed, 0.45),
    floaterOpacity: clamp01(options.floaterOpacity, 0.5),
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

const focusEvents = ref<FocusEventMessage[]>([])
const contrastResults = ref<AnalysisResult[]>([])
const typographyResults = ref<AnalysisResult[]>([])
const activeTab = ref<
  "home" | "focus" | "contrast-inspector" | "typography" | "visual-sim" | "config"
>("home")
const focusPathActive = ref(false)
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
const toolActionError = ref<string | null>(null)
const {
  extensionConfigState,
  hydrateExtensionConfig,
  resetExtensionConfig,
  buildConfigExportPayload,
  importConfigFromJsonString,
  markExportDone,
} = useExtensionConfig()
const configFileInput = ref<HTMLInputElement | null>(null)
const configPanelStyle = computed<Record<string, string>>(() => ({
  "--config-highlight": extensionConfigState.highlightColor,
}))

function triggerConfigImport(): void {
  configFileInput.value?.click()
}

function exportConfigFile(): void {
  const payload = buildConfigExportPayload()
  const fileName = `a11y-buddy.config.${new Date().toISOString().slice(0, 10)}.json`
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

async function sendToContent(
  type: string,
  toolId: ToolId,
  options?: Record<string, unknown>,
): Promise<void> {
  const currentTab = await getActiveTab()
  const tabId = currentTab?.id
  if (tabId == null) {
    throw new Error("NO_ACTIVE_TAB")
  }

  const activeUrl = currentTab?.url ?? ""
  if (activeUrl && isBlockedUrl(activeUrl)) {
    throw new Error("BLOCKED_URL")
  }

  await browser.tabs.sendMessage(tabId, {
    type,
    toolId,
    ...(options ? { options } : {}),
  })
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

  for (const tool of tools.value) {
    tool.active = statesById.get(tool.id) ?? false
  }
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
    const response = await browser.tabs.sendMessage(tabId, {
      type: "GET_TOOL_STATES",
    })

    if (response?.type === "TOOL_STATES" && Array.isArray(response.states)) {
      applyToolStates(response.states as ToolState[])
      toolActionError.value = null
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

  await sendToContent("REQUEST_PAGE_FOCUS", "focus-path")
}

async function handleToggle(id: ToolId, active: boolean): Promise<void> {
  const tool = tools.value.find((t) => t.id === id)
  if (!tool) return

  tool.active = active

  try {
    await sendToContent(active ? "ACTIVATE_TOOL" : "DEACTIVATE_TOOL", id)

    if (id === "visual-sim" && active) {
      await handleUpdate("visual-sim", visualSimOptions.value)
    }

    if (id === "contrast-inspector" && active) {
      await handleUpdate("contrast-inspector", {
        directTextOnly: contrastInspectorOptions.value.directTextOnly,
        highlightColor: extensionConfigState.highlightColor,
      })
    }

    toolActionError.value = null
  } catch (err) {
    tool.active = !active

    if (err instanceof Error && err.message === "BLOCKED_URL") {
      toolActionError.value =
        t("toolPanel.errors.blockedUrl")
      return
    }

    if (err instanceof Error && err.message === "NO_ACTIVE_TAB") {
      toolActionError.value = t("toolPanel.errors.noActiveTab")
      return
    }

    toolActionError.value = t("toolPanel.errors.activateFailed")
  }
}

async function activateFocusPath(): Promise<void> {
  if (focusPathActive.value) return

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }

  try {
    await sendToContent("ACTIVATE_TOOL", "focus-path")
    focusEvents.value = []
    focusPathActive.value = true
    toolActionError.value = null

    void sendToContent("UPDATE_TOOL", "focus-path", {
      highlightColor: extensionConfigState.highlightColor,
      showKeyboardTabInFocusMarkers: extensionConfigState.showKeyboardTabInFocusMarkers,
    }).catch(() => undefined)

    void handoffFocusToPage().catch(() => undefined)
    window.setTimeout(() => {
      void handoffFocusToPage().catch(() => undefined)
    }, 80)
    window.setTimeout(() => {
      void handoffFocusToPage().catch(() => undefined)
    }, 180)
  } catch (err) {
    focusPathActive.value = false

    if (err instanceof Error && err.message === "BLOCKED_URL") {
      toolActionError.value =
        t("toolPanel.errors.blockedUrl")
      return
    }

    if (err instanceof Error && err.message === "NO_ACTIVE_TAB") {
      toolActionError.value = t("toolPanel.errors.noActiveTab")
      return
    }

    toolActionError.value = t("toolPanel.errors.activateFailed")
  }
}

async function deactivateFocusPath(): Promise<void> {
  if (!focusPathActive.value) return

  try {
    await sendToContent("DEACTIVATE_TOOL", "focus-path")
    focusPathActive.value = false
    toolActionError.value = null
  } catch {
    toolActionError.value = t("toolPanel.errors.deactivateFailed")
  }
}

function onPanelEscapeKeydown(event: KeyboardEvent): void {
  if (!focusPathActive.value) return
  if (event.key !== "Escape") return

  event.preventDefault()
  event.stopPropagation()
  void deactivateFocusPath()
}

function openFocusTab(): void {
  activeTab.value = "focus"
}

async function handleUpdate(
  id: ToolId,
  options: Record<string, unknown>,
): Promise<void> {
  if (id === "visual-sim") {
    const normalized = normalizeVisualSimOptions(options)
    if (normalized) {
      visualSimOptions.value = normalized
      extensionConfigState.visualSimIntensityByPreset = { ...normalized.intensityByPreset }
      options = { ...normalized }
    }
  }

  try {
    await sendToContent("UPDATE_TOOL", id, options)
    toolActionError.value = null
  } catch (err) {
    console.warn("[a11y-buddy] Impossible d'envoyer UPDATE_TOOL", err)
    toolActionError.value = t("toolPanel.errors.updateFailed")
  }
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

function onRuntimeMessage(message: UIMessage): void {
  if (message.type === "FOCUS_EVENT") {
    focusEvents.value.push(message)
  } else if (message.type === "FOCUS_TRACKING_STOPPED") {
    focusPathActive.value = false
  } else if (message.type === "CONTRAST_INSPECTOR_STOPPED") {
    const contrastTool = tools.value.find((tool) => tool.id === "contrast-inspector")
    if (contrastTool) {
      contrastTool.active = false
    }
  } else if (message.type === "VISUAL_SIM_STOPPED") {
    const visualSimTool = tools.value.find((tool) => tool.id === "visual-sim")
    if (visualSimTool) {
      visualSimTool.active = false
    }
  } else if (message.type === "TOOL_STATES") {
    applyToolStates(message.states)
  } else if (message.type === "TOOL_RESULT") {
    if (message.toolId === "contrast-inspector") {
      contrastResults.value = message.results
      activeTab.value = "contrast-inspector"
    } else if (message.toolId === "typography") {
      typographyResults.value = message.results
      activeTab.value = "typography"
    }
  }
}

function clearContrastResults(): void {
  contrastResults.value = []
}

function clearTypographyResults(): void {
  typographyResults.value = []
}

function clearFocusEvents(): void {
  focusEvents.value = []
}

function isToolActive(id: ToolId): boolean {
  return tools.value.find((tool) => tool.id === id)?.active ?? false
}

onMounted(() => {
  browser.runtime.onMessage.addListener(onRuntimeMessage)
  browser.tabs.onActivated.addListener(onTabActivated)
  browser.tabs.onUpdated.addListener(onTabUpdated)
  window.addEventListener("keydown", onPanelEscapeKeydown, true)
  void syncToolStatesFromActiveTab()
  void (async () => {
    await hydrateExtensionConfig()
    applyInterfaceLanguage(extensionConfigState.language)
    applyVisualSimDefaultsFromConfig()
  })()
})

watch(
  () => extensionConfigState.language,
  (language) => {
    const locale = applyInterfaceLanguage(language)

    if (focusPathActive.value) {
      void sendToContent("UPDATE_TOOL", "focus-path", {
        highlightColor: extensionConfigState.highlightColor,
        showKeyboardTabInFocusMarkers: extensionConfigState.showKeyboardTabInFocusMarkers,
        uiLocale: locale,
      }).catch(() => undefined)
    }

    if (isToolActive("contrast-inspector")) {
      void sendToContent("UPDATE_TOOL", "contrast-inspector", {
        highlightColor: extensionConfigState.highlightColor,
        directTextOnly: contrastInspectorOptions.value.directTextOnly,
        uiLocale: locale,
      }).catch(() => undefined)
    }

    if (isToolActive("typography")) {
      void sendToContent("UPDATE_TOOL", "typography", {
        uiLocale: locale,
      }).catch(() => undefined)
    }

    if (isToolActive("visual-sim")) {
      void sendToContent("UPDATE_TOOL", "visual-sim", {
        ...visualSimOptions.value,
        uiLocale: locale,
      }).catch(() => undefined)
    }
  },
)

watch(
  () => [extensionConfigState.highlightColor, extensionConfigState.showKeyboardTabInFocusMarkers],
  ([color, showKeyboardTabInFocusMarkers]) => {
    if (!focusPathActive.value) return
    void sendToContent("UPDATE_TOOL", "focus-path", {
      highlightColor: color,
      showKeyboardTabInFocusMarkers,
      uiLocale: resolveLocaleFromPreference(extensionConfigState.language),
    }).catch(() => undefined)
  },
)

watch(
  () => [extensionConfigState.highlightColor, contrastInspectorOptions.value.directTextOnly],
  ([color, directTextOnly]) => {
    if (!isToolActive("contrast-inspector")) return
    void sendToContent("UPDATE_TOOL", "contrast-inspector", {
      highlightColor: color,
      directTextOnly,
      uiLocale: resolveLocaleFromPreference(extensionConfigState.language),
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
  browser.runtime.onMessage.removeListener(onRuntimeMessage)
  browser.tabs.onActivated.removeListener(onTabActivated)
  browser.tabs.onUpdated.removeListener(onTabUpdated)
  window.removeEventListener("keydown", onPanelEscapeKeydown, true)
})
</script>

<template>
  <div class="tool-panel d-flex flex-column h-100" :style="configPanelStyle">
    <header  class="visually-hidden">
      <h1>{{ t("app.name") }}</h1>
    </header>

    <ul class="nav nav-tabs px-3 pt-2 flex-nowrap w-100" role="tablist">
      <li class="nav-item" role="presentation">
        <button
          class="nav-link py-1 px-2"
          :class="{ active: activeTab === 'home' }"
          role="tab"
          :aria-label="t('toolPanel.tabs.home')"
          :aria-selected="activeTab === 'home'"
          @click="activeTab = 'home'"
        >
          <i class="bi bi-house-fill" aria-hidden="true"></i>
        </button>
      </li>
      <li class="nav-item" role="presentation">
        <button
          class="nav-link py-1 px-2 d-flex align-items-center gap-1"
          :class="{ active: activeTab === 'focus' }"
          role="tab"
          :aria-selected="activeTab === 'focus'"
          @click="openFocusTab"
        >
          {{ t("toolPanel.tabs.focus") }}
          <span
            v-if="focusEvents.length > 0"
            class="badge rounded-pill bg-primary"
            style="font-size: 0.6rem"
          >
            {{ focusEvents.length }}
          </span>
        </button>
      </li>
      <li class="nav-item" role="presentation">
        <button
          class="nav-link py-1 px-2 d-flex align-items-center gap-1"
          :class="{ active: activeTab === 'contrast-inspector' }"
          role="tab"
          :aria-selected="activeTab === 'contrast-inspector'"
          @click="activeTab = 'contrast-inspector'"
        >
          {{ t("toolPanel.tabs.contrast") }}
        </button>
      </li>
      <li class="nav-item" role="presentation">
        <button
          class="nav-link py-1 px-2 d-flex align-items-center gap-1"
          :class="{ active: activeTab === 'typography' }"
          role="tab"
          :aria-selected="activeTab === 'typography'"
          @click="activeTab = 'typography'"
        >
          {{ t("toolPanel.tabs.typography") }}
          <span
            v-if="typographyResults.length > 0"
            class="badge rounded-pill bg-primary"
            style="font-size: 0.6rem"
          >
            {{ typographyResults.length }}
          </span>
        </button>
      </li>
      <li class="nav-item" role="presentation">
        <button
          class="nav-link py-1 px-2"
          :class="{ active: activeTab === 'visual-sim' }"
          role="tab"
          :aria-selected="activeTab === 'visual-sim'"
          @click="activeTab = 'visual-sim'"
        >
          {{ t("toolPanel.tabs.visualSim") }}
        </button>
      </li>
      <li class="nav-item ms-auto" role="presentation">
        <button
          class="nav-link py-1 px-2"
          :class="{ active: activeTab === 'config' }"
          role="tab"
          :aria-label="t('toolPanel.tabs.config')"
          :aria-selected="activeTab === 'config'"
          @click="activeTab = 'config'"
        >
          <i class="bi bi-gear-fill" aria-hidden="true"></i>
        </button>
      </li>
    </ul>

    <div class="flex-grow-1 overflow-auto px-3 py-2 my-3">
      <div v-if="toolActionError" class="alert alert-warning py-2 px-2 small" role="alert">
        {{ toolActionError }}
      </div>

      <div v-if="activeTab === 'home'">
        <h2 class="fs-6 fw-semibold mb-2">{{ t("toolPanel.home.title") }}</h2>
        <p class="small text-body-secondary mb-2">
          {{ t("toolPanel.home.description1") }}
        </p>
        <p class="small text-body-secondary mb-0">
          {{ t("toolPanel.home.description2") }}
        </p>
      </div>

      <div v-else-if="activeTab === 'focus'">
        <div v-if="focusPathActive" class="alert alert-info py-2 px-2 mb-2 small" role="status">
          {{ t("toolPanel.focus.helpPrefix") }} <kbd>Tab</kbd> {{ t("toolPanel.focus.helpOr") }}
          <kbd>Shift</kbd>+<kbd>Tab</kbd> {{ t("toolPanel.focus.helpSuffix") }} <kbd>Esc</kbd>
          {{ t("toolPanel.focus.helpEnd") }}
        </div>

        <div class="d-flex align-items-center gap-2 mb-2">
          <button
            v-if="!focusPathActive"
            class="btn btn-sm btn-primary"
            @click="activateFocusPath"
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
          <span class="text-body-secondary small">
            {{ focusPathActive ? t("toolPanel.focus.trackingActive") : t("toolPanel.focus.trackingInactive") }}
          </span>
        </div>

        <div
          v-if="focusEvents.length === 0"
          class="text-body-secondary text-center py-4 small"
        >
          {{ t("toolPanel.focus.empty") }}
        </div>

        <FocusPathResults v-else :events="focusEvents" />
      </div>

      <div v-else-if="activeTab === 'contrast-inspector'">
        <div class="d-flex justify-content-between align-items-start mb-2 gap-2">
          <div>
            <h2 class="fs-6 fw-semibold mb-1">{{ t("toolPanel.contrast.title") }}</h2>
            <p class="small text-body-secondary mb-0">
              {{ t("toolPanel.contrast.description") }}
            </p>
          </div>
          <button
            class="btn btn-sm"
            :class="isToolActive('contrast-inspector') ? 'btn-outline-secondary' : 'btn-primary'"
            @click="handleToggle('contrast-inspector', !isToolActive('contrast-inspector'))"
          >
            {{ isToolActive("contrast-inspector") ? t("common.actions.deactivate") : t("common.actions.activate") }}
          </button>
        </div>

        <div class="form-check form-switch mb-2">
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

      <div v-else-if="activeTab === 'typography'">
        <div class="d-flex justify-content-between align-items-start mb-2 gap-2">
          <div>
            <h2 class="fs-6 fw-semibold mb-1">{{ t("toolPanel.typography.title") }}</h2>
            <p class="small text-body-secondary mb-0">
              {{ t("toolPanel.typography.description") }}
            </p>
          </div>
          <button
            class="btn btn-sm"
            :class="isToolActive('typography') ? 'btn-outline-secondary' : 'btn-primary'"
            @click="handleToggle('typography', !isToolActive('typography'))"
          >
            {{ isToolActive("typography") ? t("common.actions.deactivate") : t("common.actions.activate") }}
          </button>
        </div>

        <TypographyOptions
          v-if="isToolActive('typography')"
          @update="(opts) => handleUpdate('typography', opts)"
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

      <div v-else-if="activeTab === 'config'" class="config-mockup">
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
            <div class="form-check form-switch mb-0">
              <input
                id="config-cloud"
                v-model="extensionConfigState.cloudSync"
                class="form-check-input"
                type="checkbox"
              />
              <label class="form-check-label small" for="config-cloud">
                {{ t("toolPanel.config.cloudSync") }}
              </label>
            </div>
          </div>
        </section>
      </div>

      <div v-else>
        <div class="d-flex justify-content-between align-items-start mb-2 gap-2">
          <div>
            <h2 class="fs-6 fw-semibold mb-1">{{ t("toolPanel.visualSim.title") }}</h2>
            <p class="small text-body-secondary mb-0">
              {{ t("toolPanel.visualSim.description") }}
            </p>
          </div>
          <button
            class="btn btn-sm"
            :class="isToolActive('visual-sim') ? 'btn-outline-secondary' : 'btn-primary'"
            @click="handleToggle('visual-sim', !isToolActive('visual-sim'))"
          >
            {{ isToolActive("visual-sim") ? t("common.actions.deactivate") : t("common.actions.activate") }}
          </button>
        </div>

        <VisualSimOptions
          v-if="isToolActive('visual-sim')"
          :initial-options="visualSimOptions"
          @update="(opts) => handleUpdate('visual-sim', opts)"
        />

        <div v-else class="text-body-secondary text-center py-4 small">
          {{ t("toolPanel.visualSim.empty") }}
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tool-panel {
  --config-highlight: #ffbf47;
}

.nav-tabs .nav-link.active {
  color: color-mix(in srgb, var(--config-highlight) 65%, var(--bs-body-color));
  box-shadow: inset 0 -2px 0 color-mix(in srgb, var(--config-highlight) 72%, transparent);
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
</style>
