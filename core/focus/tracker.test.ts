import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  clearHistory,
  detectKeyboardTrap,
  getHistory,
  startTracking,
  stopTracking,
} from './tracker'

function tabTo(element: HTMLElement): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
}

describe('focus tracker', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    clearHistory()
  })

  afterEach(() => {
    stopTracking()
    clearHistory()
    document.body.innerHTML = ''
  })

  it('signale un retour clavier vers un element deja visite', () => {
    const first = document.createElement('button')
    first.id = 'first'
    const second = document.createElement('button')
    second.id = 'second'
    document.body.append(first, second)

    startTracking()
    tabTo(first)
    tabTo(second)
    tabTo(first)

    const history = getHistory()
    expect(history).toHaveLength(3)
    expect(history[0].keyboardTrapLikely).toBe(false)
    expect(history[1].keyboardTrapLikely).toBe(false)
    expect(history[2].keyboardTrapLikely).toBe(true)
    expect(detectKeyboardTrap()).toBe(true)
  })
})
