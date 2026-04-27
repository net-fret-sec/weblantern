import type { AuditTool } from '../../shared/types'
import { setActive } from '../registry'
import {
  startTracking,
  stopTracking,
  clearHistory,
  getHistory,
  detectKeyboardTrap,
} from '../../core/focus/tracker'

// ─── Overlay DOM ─────────────────────────────────────────────────────────────

const OVERLAY_ID = 'a11y-focus-path-overlay'
const MARKER_CLASS = 'a11y-focus-marker'

function getOrCreateOverlay(): HTMLElement {
  let overlay = document.getElementById(OVERLAY_ID)
  if (!overlay) {
    overlay = document.createElement('div')
    overlay.id = OVERLAY_ID
    overlay.setAttribute('aria-hidden', 'true')
    overlay.setAttribute('role', 'presentation')
    const style = document.createElement('style')
    style.textContent = `
      #${OVERLAY_ID} {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 2147483647;
        overflow: hidden;
      }
      .${MARKER_CLASS} {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: #005fcc;
        color: #fff;
        font: bold 11px/1 system-ui, sans-serif;
        border: 2px solid #fff;
        box-shadow: 0 1px 4px rgba(0,0,0,.5);
        transition: opacity .3s;
      }
      .${MARKER_CLASS}[data-warn] {
        background: #d4380d;
      }
    `
    document.head.appendChild(style)
    document.body.appendChild(overlay)
  }
  return overlay
}

function addMarker(sequence: number, rect: { top: number; left: number; width: number; height: number }, warn = false): void {
  const overlay = getOrCreateOverlay()
  const marker = document.createElement('div')
  marker.className = MARKER_CLASS
  marker.textContent = String(sequence)
  if (warn) marker.setAttribute('data-warn', '')

  // Positionner le badge en haut à droite de l'élément
  marker.style.top = `${rect.top + window.scrollY - 11}px`
  marker.style.left = `${rect.left + rect.width - 11}px`
  overlay.appendChild(marker)
}

function clearOverlay(): void {
  document.getElementById(OVERLAY_ID)?.remove()
}

// ─── Outil ───────────────────────────────────────────────────────────────────

export const focusPathTool: AuditTool = {
  id: 'focus-path',
  label: 'Parcours du focus',
  description:
    "Enregistre et visualise le chemin de l'indicateur de focus lors de la navigation au clavier. Détecte les focus invisibles, hors-viewport et les pièges clavier.",

  async activate(): Promise<void> {
    setActive('focus-path', true)
    clearHistory()
    clearOverlay()
    getOrCreateOverlay()

    // Mettre à jour l'overlay à chaque événement de focus
    document.addEventListener(
      'focusin',
      (event) => {
        if (!(event.target instanceof Element)) return
        const history = getHistory()
        const last = history[history.length - 1]
        if (!last) return

        const warn = !last.isVisible || !last.isInViewport || detectKeyboardTrap()
        addMarker(last.sequence, last.element.rect, warn)
      },
      true,
    )

    startTracking()
  },

  async deactivate(): Promise<void> {
    setActive('focus-path', false)
    stopTracking()
    clearOverlay()
  },
}
