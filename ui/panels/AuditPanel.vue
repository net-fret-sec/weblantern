<script lang="ts" setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AuditEntryDraft } from '../state/auditSession'
import type { AuditSeverity, SerializedElement } from '../../shared/types'
import {
  isCaptureVisibleTabResult,
  isContentToUIEvent,
  sendCommandToBackground,
  sendCommandToContent,
} from '../../shared/messages'
import { useAuditSession } from '../state/auditSession'

const { t } = useI18n()
const {
  auditSessionState,
  hydrateAuditSession,
  resetAuditSession,
  addAuditEntryFromDraft,
  removeAuditEntry,
  buildAuditExportPayload,
} = useAuditSession()

const draft = reactive<AuditEntryDraft>({
  summary: '',
  selector: '',
  textQuote: '',
  wcagCriterion: '',
  severity: 'major',
  comment: '',
})

const selectedElement = ref<SerializedElement | null>(null)
const statusMessage = ref('')
const isPicking = ref(false)
const isCapturing = ref(false)

const severityOptions: AuditSeverity[] = [
  'undetermined',
  'minor',
  'moderate',
  'major',
  'blocking',
]

const canSave = computed(() => draft.summary.trim().length > 0)

interface ActiveTabInfo {
  id?: number
  url?: string
}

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

async function startElementPick(): Promise<void> {
  const tab = await getActiveTab()
  if (tab?.id == null || (tab.url && isBlockedUrl(tab.url))) {
    statusMessage.value = t('auditPanel.messages.pickUnavailable')
    return
  }

  isPicking.value = true
  statusMessage.value = t('auditPanel.messages.pickStarted')
  await sendCommandToContent(tab.id, { type: 'AUDIT_ELEMENT_PICK_START' }).catch(() => {
    isPicking.value = false
    statusMessage.value = t('auditPanel.messages.pickUnavailable')
  })
}

async function captureScreenshot(): Promise<void> {
  isCapturing.value = true
  const response = await sendCommandToBackground({ type: 'CAPTURE_VISIBLE_TAB' }).catch(() => null)
  isCapturing.value = false

  if (!isCaptureVisibleTabResult(response) || !response.dataUrl) {
    statusMessage.value = t('auditPanel.messages.captureFailed')
    return
  }

  draft.screenshotDataUrl = response.dataUrl
  statusMessage.value = t('auditPanel.messages.captureReady')
}

function resetDraft(): void {
  draft.summary = ''
  draft.selector = ''
  draft.textQuote = ''
  draft.wcagCriterion = ''
  draft.severity = 'major'
  draft.comment = ''
  draft.screenshotDataUrl = undefined
  selectedElement.value = null
}

async function saveEntry(): Promise<void> {
  if (!canSave.value) return
  await addAuditEntryFromDraft(draft, selectedElement.value)
  statusMessage.value = t('auditPanel.messages.saved')
  resetDraft()
}

function exportJson(): void {
  const payload = buildAuditExportPayload()
  const fileName = `weblantern-journal-${new Date().toISOString().slice(0, 10)}.json`
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
  statusMessage.value = t('auditPanel.messages.exported', { fileName })
}

function entryTargetLabel(targetId: string): string {
  return auditSessionState.targets.find((target) => target.id === targetId)?.label ?? targetId
}

function onRuntimeMessage(message: unknown): void {
  if (!isContentToUIEvent(message)) return

  if (message.type === 'AUDIT_ELEMENT_PICKED') {
    selectedElement.value = message.element
    draft.selector = message.element.selector
    draft.textQuote = message.element.textContent ?? message.element.ariaLabel ?? ''
    isPicking.value = false
    statusMessage.value = t('auditPanel.messages.pickDone')
  }

  if (message.type === 'AUDIT_ELEMENT_PICK_CANCELLED') {
    isPicking.value = false
    statusMessage.value = t('auditPanel.messages.pickCancelled')
  }
}

onMounted(() => {
  browser.runtime.onMessage.addListener(onRuntimeMessage)
  void hydrateAuditSession()
})

onUnmounted(() => {
  browser.runtime.onMessage.removeListener(onRuntimeMessage)
})
</script>

<template>
  <section class="audit-panel">
    <div class="d-flex justify-content-between align-items-start gap-2 mb-3">
      <div>
        <h2 class="fs-6 fw-semibold mb-1">{{ t('auditPanel.title') }}</h2>
        <p class="small text-body-secondary mb-0">
          {{ t('auditPanel.subtitle') }}
        </p>
      </div>
      <button class="btn btn-sm btn-outline-secondary" @click="exportJson">
        {{ t('common.actions.exportJson') }}
      </button>
    </div>

    <div v-if="statusMessage" class="alert alert-info py-2 px-2 small" role="status">
      {{ statusMessage }}
    </div>

    <section class="border rounded px-2 py-2 mb-3">
      <h3 class="fs-6 fw-semibold mb-2">{{ t('auditPanel.form.title') }}</h3>

      <div class="mb-2">
        <label class="form-label small fw-semibold mb-1" for="audit-summary">
          {{ t('auditPanel.form.summary') }}
        </label>
        <input
          id="audit-summary"
          v-model="draft.summary"
          class="form-control form-control-sm"
          type="text"
          :placeholder="t('auditPanel.form.summaryPlaceholder')"
        />
      </div>

      <div class="mb-2">
        <label class="form-label small fw-semibold mb-1" for="audit-selector">
          {{ t('auditPanel.form.selector') }}
        </label>
        <div class="input-group input-group-sm">
          <input
            id="audit-selector"
            v-model="draft.selector"
            class="form-control font-monospace"
            type="text"
          />
          <button class="btn btn-outline-secondary" :disabled="isPicking" @click="startElementPick">
            {{ isPicking ? t('auditPanel.actions.picking') : t('auditPanel.actions.pickElement') }}
          </button>
        </div>
      </div>

      <div class="row g-2 mb-2">
        <div class="col-6">
          <label class="form-label small fw-semibold mb-1" for="audit-wcag">
            {{ t('auditPanel.form.wcag') }}
          </label>
          <input
            id="audit-wcag"
            v-model="draft.wcagCriterion"
            class="form-control form-control-sm"
            type="text"
            placeholder="2.4.7"
          />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold mb-1" for="audit-severity">
            {{ t('auditPanel.form.severity') }}
          </label>
          <select id="audit-severity" v-model="draft.severity" class="form-select form-select-sm">
            <option v-for="severity in severityOptions" :key="severity" :value="severity">
              {{ t(`auditPanel.severity.${severity}`) }}
            </option>
          </select>
        </div>
      </div>

      <div class="mb-2">
        <label class="form-label small fw-semibold mb-1" for="audit-comment">
          {{ t('auditPanel.form.comment') }}
        </label>
        <textarea
          id="audit-comment"
          v-model="draft.comment"
          class="form-control form-control-sm"
          rows="3"
        />
      </div>

      <div class="d-flex gap-2 flex-wrap">
        <button class="btn btn-sm btn-outline-secondary" :disabled="isCapturing" @click="captureScreenshot">
          {{ draft.screenshotDataUrl ? t('auditPanel.actions.recapture') : t('auditPanel.actions.capture') }}
        </button>
        <button class="btn btn-sm btn-primary" :disabled="!canSave" @click="saveEntry">
          {{ t('auditPanel.actions.save') }}
        </button>
        <button class="btn btn-sm btn-outline-secondary" @click="resetDraft">
          {{ t('common.actions.clear') }}
        </button>
      </div>

      <div v-if="draft.screenshotDataUrl" class="small text-body-secondary mt-2">
        {{ t('auditPanel.messages.captureAttached') }}
      </div>
    </section>

    <section>
      <div class="d-flex justify-content-between align-items-center mb-2">
        <h3 class="fs-6 fw-semibold mb-0">
          {{ t('auditPanel.entries.title', { count: auditSessionState.entries.length }) }}
        </h3>
        <button class="btn btn-sm btn-outline-danger py-0" @click="resetAuditSession">
          {{ t('common.actions.reset') }}
        </button>
      </div>

      <div v-if="auditSessionState.entries.length === 0" class="text-body-secondary text-center py-4 small">
        {{ t('auditPanel.entries.empty') }}
      </div>

      <article
        v-for="entry in auditSessionState.entries"
        :key="entry.id"
        class="border rounded px-2 py-2 mb-2 small"
      >
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div>
            <div class="fw-semibold">{{ entry.summary }}</div>
            <div class="text-body-secondary">
              {{ entryTargetLabel(entry.targetId) }}
              <span v-if="entry.locator?.selector" class="font-monospace ms-1">{{ entry.locator.selector }}</span>
            </div>
          </div>
          <button class="btn btn-sm btn-outline-danger py-0" @click="removeAuditEntry(entry.id)">
            {{ t('auditPanel.actions.delete') }}
          </button>
        </div>

        <div class="mt-1">
          <span class="badge text-bg-secondary me-1">{{ t(`auditPanel.severity.${entry.impact}`) }}</span>
          <span v-if="entry.wcagRefs?.length" class="badge text-bg-light border">
            WCAG {{ entry.wcagRefs.map((ref) => ref.criterion).join(', ') }}
          </span>
          <span v-if="entry.evidence.some((item) => item.type === 'screenshot')" class="badge text-bg-info ms-1">
            {{ t('auditPanel.entries.screenshot') }}
          </span>
        </div>

        <p v-if="entry.notes[0]?.text" class="mb-0 mt-2">{{ entry.notes[0].text }}</p>
      </article>
    </section>
  </section>
</template>
