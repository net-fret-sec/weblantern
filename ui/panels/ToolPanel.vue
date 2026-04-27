<script lang="ts" setup>
import { ref, onMounted, onUnmounted } from "vue"
import type { ToolId, AnalysisResult } from "../../shared/types"
import type { UIMessage, FocusEventMessage } from "../../shared/messages"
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

// ─── Communication avec le content script ────────────────────────────────────

async function getActiveTab(): Promise<number | null> {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true })
  return tabs[0]?.id ?? null
}

async function sendToContent(
  type: string,
  toolId: ToolId,
  options?: Record<string, unknown>,
): Promise<void> {
  const tabId = await getActiveTab()
  if (tabId == null) return

  await browser.tabs.sendMessage(tabId, {
    type,
    toolId,
    ...(options ? { options } : {}),
  })
}

async function handleToggle(id: ToolId, active: boolean): Promise<void> {
  const tool = tools.value.find((t) => t.id === id)
  if (!tool) return

  tool.active = active

  try {
    await sendToContent(active ? "ACTIVATE_TOOL" : "DEACTIVATE_TOOL", id)
  } catch {
    // Le content script n'est peut-être pas encore injecté (page restreinte, etc.)
    tool.active = !active
  }
}

async function handleUpdate(
  id: ToolId,
  options: Record<string, unknown>,
): Promise<void> {
  try {
    await sendToContent("UPDATE_TOOL", id, options)
  } catch (err) {
    console.warn("[aide-a11y] Impossible d'envoyer UPDATE_TOOL", err)
  }
}

// ─── Réception des résultats depuis le content script ────────────────────────

function onRuntimeMessage(message: UIMessage): void {
  if (message.type === "FOCUS_EVENT") {
    focusEvents.value.push(message)
    activeTab.value = "results"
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
})

onUnmounted(() => {
  browser.runtime.onMessage.removeListener(onRuntimeMessage)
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
