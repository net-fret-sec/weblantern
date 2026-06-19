import type { AccessibleNameInspection, ToolModule } from '../../shared/types'
import { inspectAccessibleName } from '../../core/a11y/accessibleName'
import { sendEventToUI } from '../../shared/messages'
import { setActive } from '../registry'
import {
  hydrateRuntimeLocaleFromStorage,
  setRuntimeLocale,
  tRuntime,
  type AppLocale,
} from '../../shared/i18n/runtime'

const STYLE_ID = 'a11y-name-explorer-style'
const TOOLTIP_ID = 'a11y-name-explorer-tooltip'
const TARGET_CLASS = 'a11y-name-explorer-target'

let active = false
let lastElement: Element | null = null

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
    .${TARGET_CLASS} {
      outline: 3px solid #7c3aed !important;
      outline-offset: 2px !important;
    }

    #${TOOLTIP_ID} {
      position: fixed;
      z-index: 2147483647;
      max-width: min(360px, calc(100vw - 24px));
      padding: 8px 10px;
      border-radius: 6px;
      background: #111827;
      color: #fff;
      box-shadow: 0 8px 24px rgba(0,0,0,.28);
      font: 12px/1.35 system-ui, sans-serif;
      pointer-events: none;
      white-space: normal;
    }

    #${TOOLTIP_ID} strong {
      display: inline-block;
      min-width: 82px;
      color: #d1d5db;
      font-weight: 600;
    }
  `
  document.head.appendChild(style)
}

function tooltip(): HTMLDivElement {
  let node = document.getElementById(TOOLTIP_ID) as HTMLDivElement | null
  if (!node) {
    node = document.createElement('div')
    node.id = TOOLTIP_ID
    node.setAttribute('role', 'status')
    node.setAttribute('aria-live', 'polite')
    document.body.appendChild(node)
  }
  return node
}

function clearTarget(): void {
  document.querySelectorAll(`.${TARGET_CLASS}`).forEach((el) => {
    el.classList.remove(TARGET_CLASS)
  })
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderTooltip(inspection: AccessibleNameInspection, x: number, y: number): void {
  const node = tooltip()
  node.innerHTML = `
    <div><strong>Role:</strong> ${escapeHtml(inspection.role || '-')}</div>
    <div><strong>Name:</strong> ${escapeHtml(inspection.name || '-')}</div>
    <div><strong>Description:</strong> ${escapeHtml(inspection.description || '-')}</div>
  `

  const left = Math.min(window.innerWidth - 24, Math.max(12, x + 14))
  const top = Math.min(window.innerHeight - 24, Math.max(12, y + 14))
  node.style.left = `${left}px`
  node.style.top = `${top}px`
}

async function inspectTarget(el: Element, x: number, y: number): Promise<void> {
  if (el === lastElement) return
  if (el.closest(`#${TOOLTIP_ID}, #a11y-focus-path-overlay`)) return

  lastElement = el
  clearTarget()
  el.classList.add(TARGET_CLASS)

  const inspection = inspectAccessibleName(el)
  renderTooltip(inspection, x, y)

  await sendEventToUI({
    type: 'ACCESSIBLE_NAME_INSPECTED',
    inspection,
  }).catch(() => {
    // L'UI n'est peut-être pas ouverte.
  })
}

function onPointerMove(event: PointerEvent): void {
  if (!active) return
  const target = event.target
  if (!(target instanceof Element)) return
  void inspectTarget(target, event.clientX, event.clientY)
}

function onScrollOrResize(): void {
  document.getElementById(TOOLTIP_ID)?.remove()
}

function attach(): void {
  ensureStyle()
  document.addEventListener('pointermove', onPointerMove, true)
  window.addEventListener('scroll', onScrollOrResize, true)
  window.addEventListener('resize', onScrollOrResize)
}

function detach(): void {
  document.removeEventListener('pointermove', onPointerMove, true)
  window.removeEventListener('scroll', onScrollOrResize, true)
  window.removeEventListener('resize', onScrollOrResize)
  clearTarget()
  document.getElementById(TOOLTIP_ID)?.remove()
  document.getElementById(STYLE_ID)?.remove()
  lastElement = null
}

export const accessibleNameExplorerTool: ToolModule = {
  id: 'accessible-name-explorer',
  label: tRuntime('tools.accessibleNameExplorer.label'),
  description: tRuntime('tools.accessibleNameExplorer.description'),

  async enable(): Promise<void> {
    await hydrateRuntimeLocaleFromStorage()
    active = true
    setActive('accessible-name-explorer', true)
    attach()
  },

  async disable(): Promise<void> {
    active = false
    setActive('accessible-name-explorer', false)
    detach()
  },

  async cleanup(): Promise<void> {
    active = false
    setActive('accessible-name-explorer', false)
    detach()
  },

  async configure(options: unknown): Promise<void> {
    if (typeof options !== 'object' || options === null) return
    const uiLocale = (options as Record<string, unknown>).uiLocale
    if (uiLocale === 'fr' || uiLocale === 'en') {
      setRuntimeLocale(uiLocale as AppLocale)
    }
  },
}
