<script lang="ts" setup>
import { ref, onMounted, onUnmounted } from "vue"
import type { ToolId, ToolState, AnalysisResult } from "../../shared/types"
import type { UIMessage, FocusEventMessage } from "../../shared/messages"
import type { SimPreset } from "../../tools/visual-sim/index"
import ToolCard from "../components/ToolCard.vue"
import VisualSimOptions from "./options/VisualSimOptions.vue"
import TypographyOptions from "./options/TypographyOptions.vue"
import FocusPathResults from "./results/FocusPathResults.vue"
import ContrastResults from "./results/ContrastResults.vue"
import TypographyResults from "./results/TypographyResults.vue"

// ─── État ────────────────────────────────────────────────────────────────────

interface ToolEntry {
  id: ToolId
  label: string
  description: string
  active: boolean
}

interface VisualSimPanelOptions {
  preset: SimPreset
  intensity: number
  tunnelRadius: number
  glareStrength: number
  floaterDensity: number
  floaterSpeed: number
  floaterOpacity: number
}

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback
  return Math.max(0, Math.min(1, value))
}

function normalizeVisualSimOptions(options: Record<string, unknown>): VisualSimPanelOptions | null {
  const preset = options.preset
  if (typeof preset !== 'string') return null

  return {
    preset: preset as SimPreset,
    intensity: clamp01(options.intensity, 1),
    tunnelRadius: clamp01(options.tunnelRadius, 0.5),
    glareStrength: clamp01(options.glareStrength, 0.65),
    floaterDensity: clamp01(options.floaterDensity, 0.45),
    floaterSpeed: clamp01(options.floaterSpeed, 0.45),
    floaterOpacity: clamp01(options.floaterOpacity, 0.5),
  }
}

const tools = ref<ToolEntry[]>([
  {
    id: "focus-path",
    label: "Parcours du focus",
    description:
      "Visualise le chemin de navigation clavier et détecte les anomalies.",
    active: false,
  },
  {
    id: "visual-sim",
    label: "Simulation visuelle",
    description:
      "Simule des déficiences visuelles (daltonisme, flou, vision tunnel…).",
    active: false,
  },
  {
    id: "typography",
    label: "Stress-test typographique",
    description:
      "Teste la robustesse de la mise en page avec des presets d'espacement.",
    active: false,
  },
  {
    id: "contrast-inspector",
    label: "Inspecteur de contraste",
    description:
      "Cliquez sur un élément pour analyser son ratio de contraste texte/fond.",
    active: false,
  },
])

const focusEvents = ref<FocusEventMessage[]>([])
const contrastResults = ref<AnalysisResult[]>([])
const typographyResults = ref<AnalysisResult[]>([])
const activeTab = ref<"tools" | "results">("tools")
const visualSimOptions = ref<VisualSimPanelOptions>({
  preset: 'grayscale',
  intensity: 1,
  tunnelRadius: 0.5,
  glareStrength: 0.65,
  floaterDensity: 0.45,
  floaterSpeed: 0.45,
  floaterOpacity: 0.5,
})
const isDev = import.meta.env.DEV
const devPlaygroundUrl = 'http://localhost:3000/dev-playground.html'
const toolActionError = ref<string | null>(null)

interface ActiveTabInfo {
  id?: number
  url?: string
}

// ─── Communication avec le content script ────────────────────────────────────

async function getActiveTab(): Promise<ActiveTabInfo | null> {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true })
  return (tabs[0] as ActiveTabInfo | undefined) ?? null
}

function isBlockedUrl(url: string): boolean {
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('view-source:') ||
    url.startsWith('devtools://')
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
    throw new Error('NO_ACTIVE_TAB')
  }

  const activeUrl = currentTab?.url ?? ''
  if (activeUrl && isBlockedUrl(activeUrl)) {
    throw new Error('BLOCKED_URL')
  }

  await browser.tabs.sendMessage(tabId, {
    type,
    toolId,
    ...(options ? { options } : {}),
  })
}

function applyToolStates(states: ToolState[]): void {
  const statesById = new Map(states.map((state) => [state.id, state.active]))
  const visualSimState = states.find((state) => state.id === 'visual-sim')

  if (visualSimState?.options) {
    const normalized = normalizeVisualSimOptions(visualSimState.options)
    if (normalized) {
      visualSimOptions.value = normalized
    }
  }

  for (const tool of tools.value) {
    tool.active = statesById.get(tool.id) ?? false
  }
}

function resetToolStates(): void {
  for (const tool of tools.value) {
    tool.active = false
  }
}

async function syncToolStatesFromActiveTab(): Promise<void> {
  const currentTab = await getActiveTab()
  const tabId = currentTab?.id

  if (tabId == null) {
    resetToolStates()
    return
  }

  const activeUrl = currentTab?.url ?? ''
  if (activeUrl && isBlockedUrl(activeUrl)) {
    resetToolStates()
    return
  }

  try {
    const response = await browser.tabs.sendMessage(tabId, {
      type: 'GET_TOOL_STATES',
    })

    if (response?.type === 'TOOL_STATES' && Array.isArray(response.states)) {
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
  if (changeInfo.status === 'complete' || changeInfo.url) {
    void syncToolStatesFromActiveTab()
  }
}

async function openDevPlayground(): Promise<void> {
  if (!isDev) return
  toolActionError.value = null
  await browser.tabs.create({ url: devPlaygroundUrl })
}

async function handleToggle(id: ToolId, active: boolean): Promise<void> {
  const tool = tools.value.find((t) => t.id === id)
  if (!tool) return

  tool.active = active

  try {
    await sendToContent(active ? "ACTIVATE_TOOL" : "DEACTIVATE_TOOL", id)

    if (id === 'visual-sim' && active) {
      await handleUpdate('visual-sim', visualSimOptions.value)
    }

    toolActionError.value = null
  } catch (err) {
    // Le content script n'est peut-être pas encore injecté (page restreinte, etc.)
    tool.active = !active

    if (err instanceof Error && err.message === 'BLOCKED_URL') {
      toolActionError.value =
        "Cette page ne permet pas l'injection des outils (chrome://, page d'extension, DevTools, etc.). Ouvrez une page web classique (http/https)."
      return
    }

    if (err instanceof Error && err.message === 'NO_ACTIVE_TAB') {
      toolActionError.value =
        "Aucun onglet actif detecte pour lancer l'outil."
      return
    }

    toolActionError.value =
      "Impossible d'activer l'outil sur l'onglet courant. Chargez une page web standard puis reessayez."
  }
}

async function handleUpdate(
  id: ToolId,
  options: Record<string, unknown>,
): Promise<void> {
  if (id === 'visual-sim') {
    const normalized = normalizeVisualSimOptions(options)
    if (normalized) {
      visualSimOptions.value = normalized
    }
  }

  try {
    await sendToContent("UPDATE_TOOL", id, options)
    toolActionError.value = null
  } catch (err) {
    console.warn("[aide-a11y] Impossible d'envoyer UPDATE_TOOL", err)
    toolActionError.value =
      "Mise a jour de l'outil impossible sur cette page."
  }
}

// ─── Réception des résultats depuis le content script ────────────────────────

function onRuntimeMessage(message: UIMessage): void {
  if (message.type === "FOCUS_EVENT") {
    focusEvents.value.push(message)
    activeTab.value = "results"
  } else if (message.type === 'TOOL_STATES') {
    applyToolStates(message.states)
  } else if (message.type === "TOOL_RESULT") {
    if (message.toolId === "contrast-inspector") {
      contrastResults.value = message.results
      activeTab.value = "results"
    } else if (message.toolId === "typography") {
      typographyResults.value = message.results
      activeTab.value = "results"
    }
  }
}

function clearResults(): void {
  focusEvents.value = []
  contrastResults.value = []
  typographyResults.value = []
}

onMounted(() => {
  browser.runtime.onMessage.addListener(onRuntimeMessage)
  browser.tabs.onActivated.addListener(onTabActivated)
  browser.tabs.onUpdated.addListener(onTabUpdated)
  void syncToolStatesFromActiveTab()
})

onUnmounted(() => {
  browser.runtime.onMessage.removeListener(onRuntimeMessage)
  browser.tabs.onActivated.removeListener(onTabActivated)
  browser.tabs.onUpdated.removeListener(onTabUpdated)
})

const hasResults = () =>
  focusEvents.value.length > 0 ||
  contrastResults.value.length > 0 ||
  typographyResults.value.length > 0
</script>

<template>
  <div class="tool-panel d-flex flex-column h-100">
    <!-- En-tête -->
    <header
      class="px-3 py-2 border-bottom bg-body-secondary d-flex align-items-center gap-2"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
      <span class="fw-semibold">Aide a11y</span>
      <button
        v-if="isDev"
        class="btn btn-sm btn-outline-primary py-0"
        type="button"
        @click="openDevPlayground"
      >
        Page test
      </button>
      <span class="badge bg-secondary ms-auto" style="font-size: 0.65rem"
        >v0.1.0</span
      >
    </header>

    <!-- Onglets -->
    <ul class="nav nav-tabs px-3 pt-2" role="tablist">
      <li class="nav-item" role="presentation">
        <button
          class="nav-link py-1 px-2"
          :class="{ active: activeTab === 'tools' }"
          role="tab"
          :aria-selected="activeTab === 'tools'"
          @click="activeTab = 'tools'"
        >
          Outils
        </button>
      </li>
      <li class="nav-item" role="presentation">
        <button
          class="nav-link py-1 px-2 d-flex align-items-center gap-1"
          :class="{ active: activeTab === 'results' }"
          role="tab"
          :aria-selected="activeTab === 'results'"
          @click="activeTab = 'results'"
        >
          Résultats
          <span
            v-if="hasResults()"
            class="badge rounded-pill bg-primary"
            style="font-size: 0.6rem"
          >
            {{
              focusEvents.length +
              contrastResults.length +
              typographyResults.length
            }}
          </span>
        </button>
      </li>
    </ul>

    <!-- Contenu -->
    <div class="flex-grow-1 overflow-auto px-3 py-2">
      <!-- Onglet Outils -->
      <div v-if="activeTab === 'tools'">
        <div v-if="toolActionError" class="alert alert-warning py-2 px-2 small" role="alert">
          {{ toolActionError }}
          <button
            v-if="isDev"
            type="button"
            class="btn btn-sm btn-outline-warning ms-2 py-0"
            @click="openDevPlayground"
          >
            Ouvrir la page test
          </button>
        </div>

        <ToolCard
          v-for="tool in tools"
          :key="tool.id"
          :id="tool.id"
          :label="tool.label"
          :description="tool.description"
          :active="tool.active"
          @toggle="handleToggle"
        >
          <VisualSimOptions
            v-if="tool.id === 'visual-sim' && tool.active"
            :initial-options="visualSimOptions"
            @update="(opts) => handleUpdate('visual-sim', opts)"
          />
          <TypographyOptions
            v-if="tool.id === 'typography' && tool.active"
            @update="(opts) => handleUpdate('typography', opts)"
          />
        </ToolCard>
      </div>

      <!-- Onglet Résultats -->
      <div v-else>
        <div class="d-flex justify-content-between align-items-center mb-2">
          <span class="text-body-secondary small"
            >Résultats de l'inspection</span
          >
          <button
            class="btn btn-sm btn-outline-secondary py-0"
            :disabled="!hasResults()"
            @click="clearResults"
          >
            Effacer
          </button>
        </div>

        <div
          v-if="!hasResults()"
          class="text-body-secondary text-center py-4 small"
        >
          Activez un outil et interagissez avec la page.
        </div>

        <FocusPathResults v-if="focusEvents.length > 0" :events="focusEvents" />
        <ContrastResults
          v-if="contrastResults.length > 0"
          :results="contrastResults"
        />
        <TypographyResults
          v-if="typographyResults.length > 0"
          :results="typographyResults"
        />
      </div>
    </div>
  </div>
</template>
