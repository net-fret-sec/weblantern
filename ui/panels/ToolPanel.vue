<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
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
    label: "Inspecteur de contraste",
    description: "Cliquez sur un element pour analyser son ratio de contraste texte/fond.",
    active: false,
  },
  {
    id: "typography",
    label: "Stress-test typographique",
    description: "Teste la robustesse de la mise en page avec des presets d'espacement.",
    active: false,
  },
  {
    id: "visual-sim",
    label: "Simulation visuelle",
    description: "Simule des deficiences visuelles (daltonisme, flou, vision tunnel suivi souris...).",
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
        ? `Import impossible: ${error.message}`
        : "Import impossible: erreur inconnue."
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
        "Cette page ne permet pas l'injection des outils (chrome://, page d'extension, DevTools, etc.). Ouvrez une page web classique (http/https)."
      return
    }

    if (err instanceof Error && err.message === "NO_ACTIVE_TAB") {
      toolActionError.value = "Aucun onglet actif detecte pour lancer l'outil."
      return
    }

    toolActionError.value =
      "Impossible d'activer l'outil sur l'onglet courant. Chargez une page web standard puis reessayez."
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
        "Cette page ne permet pas l'injection des outils (chrome://, page d'extension, DevTools, etc.). Ouvrez une page web classique (http/https)."
      return
    }

    if (err instanceof Error && err.message === "NO_ACTIVE_TAB") {
      toolActionError.value = "Aucun onglet actif detecte pour lancer l'outil."
      return
    }

    toolActionError.value =
      "Impossible d'activer l'outil sur l'onglet courant. Chargez une page web standard puis reessayez."
  }
}

async function deactivateFocusPath(): Promise<void> {
  if (!focusPathActive.value) return

  try {
    await sendToContent("DEACTIVATE_TOOL", "focus-path")
    focusPathActive.value = false
    toolActionError.value = null
  } catch {
    toolActionError.value = "Impossible de desactiver l'outil sur l'onglet courant."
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
    toolActionError.value = "Mise a jour de l'outil impossible sur cette page."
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
    applyVisualSimDefaultsFromConfig()
  })()
})

watch(
  () => [extensionConfigState.highlightColor, extensionConfigState.showKeyboardTabInFocusMarkers],
  ([color, showKeyboardTabInFocusMarkers]) => {
    if (!focusPathActive.value) return
    void sendToContent("UPDATE_TOOL", "focus-path", {
      highlightColor: color,
      showKeyboardTabInFocusMarkers,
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
      <h1>A11y Buddy</h1>
    </header>

    <ul class="nav nav-tabs px-3 pt-2 flex-nowrap w-100" role="tablist">
      <li class="nav-item" role="presentation">
        <button
          class="nav-link py-1 px-2"
          :class="{ active: activeTab === 'home' }"
          role="tab"
          :aria-label="'Accueil'"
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
          Parcours du focus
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
          Contrastes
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
          Texte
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
          Visualisation
        </button>
      </li>
      <li class="nav-item ms-auto" role="presentation">
        <button
          class="nav-link py-1 px-2"
          :class="{ active: activeTab === 'config' }"
          role="tab"
          :aria-label="'Configuration'"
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
        <h2 class="fs-6 fw-semibold mb-2">Bienvenue dans A11y Buddy</h2>
        <p class="small text-body-secondary mb-2">
          Lancez un outil pour inspecter rapidement l'accessibilite de la page active.
        </p>
        <p class="small text-body-secondary mb-0">
          Utilisez les onglets pour tester le contraste, la typographie, les simulations visuelles et le parcours focus.
        </p>
      </div>

      <div v-else-if="activeTab === 'focus'">
        <div v-if="focusPathActive" class="alert alert-info py-2 px-2 mb-2 small" role="status">
          Utilisez <kbd>Tab</kbd> ou <kbd>Shift</kbd>+<kbd>Tab</kbd> pour
          tester le parcours du focus, puis <kbd>Esc</kbd> pour arreter le suivi.
        </div>

        <div class="d-flex align-items-center gap-2 mb-2">
          <button
            v-if="!focusPathActive"
            class="btn btn-sm btn-primary"
            @click="activateFocusPath"
          >
            Demarrer le suivi
          </button>
          <button
            v-else
            class="btn btn-sm btn-outline-secondary"
            @click="deactivateFocusPath"
          >
            Arreter le suivi
          </button>
          <button
            class="btn btn-sm btn-outline-secondary"
            :disabled="focusEvents.length === 0"
            @click="clearFocusEvents"
          >
            Effacer
          </button>
          <span class="text-body-secondary small">
            {{ focusPathActive ? "Suivi actif" : "Suivi inactif" }}
          </span>
        </div>

        <div
          v-if="focusEvents.length === 0"
          class="text-body-secondary text-center py-4 small"
        >
          Activez le suivi puis naviguez au clavier dans la page.
        </div>

        <FocusPathResults v-else :events="focusEvents" />
      </div>

      <div v-else-if="activeTab === 'contrast-inspector'">
        <div class="d-flex justify-content-between align-items-start mb-2 gap-2">
          <div>
            <h2 class="fs-6 fw-semibold mb-1">Inspecteur de contraste</h2>
            <p class="small text-body-secondary mb-0">
              Cliquez sur un element pour analyser son ratio texte/fond.
            </p>
          </div>
          <button
            class="btn btn-sm"
            :class="isToolActive('contrast-inspector') ? 'btn-outline-secondary' : 'btn-primary'"
            @click="handleToggle('contrast-inspector', !isToolActive('contrast-inspector'))"
          >
            {{ isToolActive("contrast-inspector") ? "Desactiver" : "Activer" }}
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
            Limiter l'analyse texte a l'element cible (texte direct uniquement)
          </label>
        </div>
        <p class="small text-body-secondary mt-n1 mb-2">
          Desactivez cette option pour prendre en compte le texte des descendants.
        </p>

        <div class="d-flex justify-content-end mb-2">
          <button
            class="btn btn-sm btn-outline-secondary py-0"
            :disabled="contrastResults.length === 0"
            @click="clearContrastResults"
          >
            Effacer
          </button>
        </div>

        <div
          v-if="contrastResults.length === 0"
          class="text-body-secondary text-center py-4 small"
        >
          Activez l'outil puis cliquez sur des elements de la page.
        </div>

        <ContrastResults v-else :results="contrastResults" />
      </div>

      <div v-else-if="activeTab === 'typography'">
        <div class="d-flex justify-content-between align-items-start mb-2 gap-2">
          <div>
            <h2 class="fs-6 fw-semibold mb-1">Stress-test typographique</h2>
            <p class="small text-body-secondary mb-0">
              Teste la robustesse de la mise en page avec des presets d'espacement.
            </p>
          </div>
          <button
            class="btn btn-sm"
            :class="isToolActive('typography') ? 'btn-outline-secondary' : 'btn-primary'"
            @click="handleToggle('typography', !isToolActive('typography'))"
          >
            {{ isToolActive("typography") ? "Desactiver" : "Activer" }}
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
            Effacer
          </button>
        </div>

        <div
          v-if="typographyResults.length === 0"
          class="text-body-secondary text-center py-4 small"
        >
          Activez l'outil et appliquez un preset pour voir les resultats.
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
          <h2 class="fs-6 fw-semibold mb-1">Configuration de l'extension</h2>
          <p class="small mb-0 text-body-secondary">
            Prototype visuel pour preparer les parametres globaux et les workflows d'equipe.
          </p>
        </div>

        <section class="card border-0 shadow-sm mb-3">
          <div class="card-body py-3 px-3">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-3">
              <div>
                <h3 class="fs-6 fw-semibold mb-1">Interface</h3>
                <p class="small text-body-secondary mb-0">
                  Personnalisez l'affichage du panneau et la langue de l'application.
                </p>
              </div>
              <span class="badge text-bg-light border">Mock-up</span>
            </div>

            <div class="mb-3">
              <label class="form-label small fw-semibold mb-1" for="config-language">
                Langue de l'interface
              </label>
              <select id="config-language" v-model="extensionConfigState.language" class="form-select form-select-sm">
                <option value="auto">Detecter automatiquement (navigateur)</option>
                <option value="fr">Francais</option>
                <option value="en">English</option>
                <option value="es" disabled>Espanol (bientot)</option>
                <option value="de" disabled>Deutsch (bientot)</option>
              </select>
            </div>

            <div class="mb-0">
              <label class="form-label small fw-semibold mb-1" for="config-density">
                Densite du panneau
              </label>
              <div class="btn-group w-100" role="group" aria-label="Densite d'interface">
                <input
                  id="density-compact"
                  v-model="extensionConfigState.density"
                  type="radio"
                  class="btn-check"
                  value="compact"
                  name="density"
                />
                <label class="btn btn-outline-secondary btn-sm" for="density-compact">Compact</label>

                <input
                  id="density-comfortable"
                  v-model="extensionConfigState.density"
                  type="radio"
                  class="btn-check"
                  value="comfortable"
                  name="density"
                />
                <label class="btn btn-outline-secondary btn-sm" for="density-comfortable">
                  Confort
                </label>

                <input
                  id="density-large"
                  v-model="extensionConfigState.density"
                  type="radio"
                  class="btn-check"
                  value="large"
                  name="density"
                />
                <label class="btn btn-outline-secondary btn-sm" for="density-large">Large</label>
              </div>
            </div>
          </div>
        </section>

        <section class="card border-0 shadow-sm mb-3">
          <div class="card-body py-3 px-3">
            <h3 class="fs-6 fw-semibold mb-1">Highlights</h3>
            <p class="small text-body-secondary mb-3">
              Definissez la couleur principale pour les surlignages des outils interactifs.
            </p>

            <div class="d-flex align-items-center gap-2 mb-2">
              <input
                v-model="extensionConfigState.highlightColor"
                class="form-control form-control-color"
                type="color"
                title="Choisir une couleur"
                aria-label="Couleur de highlight"
              />
              <input
                v-model="extensionConfigState.highlightColor"
                type="text"
                class="form-control form-control-sm font-monospace"
                aria-label="Code hex de la couleur"
              />
            </div>

            <div class="d-flex align-items-center gap-2 flex-wrap">
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #ffbf47"
                @click="extensionConfigState.highlightColor = '#ffbf47'"
              >
                Ambre
              </button>
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #00a88e"
                @click="extensionConfigState.highlightColor = '#00a88e'"
              >
                Turquoise
              </button>
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #2f80ed"
                @click="extensionConfigState.highlightColor = '#2f80ed'"
              >
                Ocean
              </button>
              <button
                class="btn btn-sm preset-chip"
                style="--chip: #d64550"
                @click="extensionConfigState.highlightColor = '#d64550'"
              >
                Corail
              </button>
            </div>

            <div class="mt-3 p-2 rounded-2 config-preview">
              <div class="small fw-semibold mb-1">Apercu rapide</div>
              <div class="small text-body-secondary">
                Langue: {{ extensionConfigState.language }}
                | Densite: {{ extensionConfigState.density }}
                | Couleur: {{ extensionConfigState.highlightColor }}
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
                Afficher la tabulation clavier dans les pastilles
              </label>
            </div>
          </div>
        </section>

        <section class="card border-0 shadow-sm mb-3">
          <div class="card-body py-3 px-3">
            <h3 class="fs-6 fw-semibold mb-1">Fichier de configuration</h3>
            <p class="small text-body-secondary mb-3">
              Exportez vos preferences pour les partager ou chargez un profil existant.
            </p>

            <div class="d-flex gap-2 flex-wrap mb-2">
              <button class="btn btn-sm btn-primary" @click="exportConfigFile">
                Exporter la config
              </button>
              <button class="btn btn-sm btn-outline-secondary" @click="triggerConfigImport">
                Charger un fichier
              </button>
              <button class="btn btn-sm btn-outline-danger" @click="resetExtensionConfig">
                Reinitialiser
              </button>
            </div>

            <p class="small text-body-secondary mb-0">{{ extensionConfigState.statusMessage }}</p>
          </div>
        </section>

        <section class="card border-0 shadow-sm mb-3">
          <div class="card-body py-3 px-3">
            <h3 class="fs-6 fw-semibold mb-2">Options avancees (idee)</h3>
            <div class="form-check form-switch mb-2">
              <input
                id="config-autosave"
                v-model="extensionConfigState.autosave"
                class="form-check-input"
                type="checkbox"
              />
              <label class="form-check-label small" for="config-autosave">
                Sauvegarde automatique des changements locaux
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
                Synchronisation cloud d'equipe (futur)
              </label>
            </div>
          </div>
        </section>
      </div>

      <div v-else>
        <div class="d-flex justify-content-between align-items-start mb-2 gap-2">
          <div>
            <h2 class="fs-6 fw-semibold mb-1">Simulation visuelle</h2>
            <p class="small text-body-secondary mb-0">
              Simule des deficits visuels (daltonisme, flou, vision tunnel, flou peripherique, glare).
            </p>
          </div>
          <button
            class="btn btn-sm"
            :class="isToolActive('visual-sim') ? 'btn-outline-secondary' : 'btn-primary'"
            @click="handleToggle('visual-sim', !isToolActive('visual-sim'))"
          >
            {{ isToolActive("visual-sim") ? "Desactiver" : "Activer" }}
          </button>
        </div>

        <VisualSimOptions
          v-if="isToolActive('visual-sim')"
          :initial-options="visualSimOptions"
          @update="(opts) => handleUpdate('visual-sim', opts)"
        />

        <div v-else class="text-body-secondary text-center py-4 small">
          Activez l'outil pour appliquer une simulation visuelle a la page active.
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
