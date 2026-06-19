import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  clearHistory,
  detectKeyboardTrap,
  getHistory,
  startTracking,
  stopTracking,
} from './tracker'

function tabTo(element: HTMLElement, shiftKey = false): void {
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true }),
  )
  element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
}

function pointerFocusTo(element: HTMLElement): void {
  document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
}

function programmaticFocusTo(element: HTMLElement): void {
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

  it('ne signale rien sur un parcours Tab lineaire A -> B -> C', () => {
    const first = document.createElement('button')
    first.id = 'a'
    const second = document.createElement('button')
    second.id = 'b'
    const third = document.createElement('button')
    third.id = 'c'
    document.body.append(first, second, third)

    startTracking()
    tabTo(first)
    tabTo(second)
    tabTo(third)

    const history = getHistory()
    expect(history).toHaveLength(3)
    expect(history[0].keyboardDirection).toBe('forward')
    expect(history[0].focusSignal).toBeUndefined()
    expect(history[1].focusSignal).toBeUndefined()
    expect(history[2].focusSignal).toBeUndefined()
    expect(history[2].keyboardTrapLikely).toBe(false)
    expect(detectKeyboardTrap()).toBe(false)
  })

  it('signale keyboard-return sur un retour simple A -> B -> A', () => {
    const first = document.createElement('button')
    first.id = 'a'
    const second = document.createElement('button')
    second.id = 'b'
    document.body.append(first, second)

    startTracking()
    tabTo(first)
    tabTo(second)
    tabTo(first)

    const history = getHistory()
    expect(history).toHaveLength(3)
    expect(history[0].keyboardTrapLikely).toBe(false)
    expect(history[1].keyboardTrapLikely).toBe(false)
    expect(history[2].focusSignal).toBe('keyboard-return')
    expect(history[2].keyboardTrapLikely).toBe(true)
    expect(detectKeyboardTrap()).toBe(true)
  })

  it('signale keyboard-loop sur une boucle serree A -> B -> A -> B', () => {
    const first = document.createElement('button')
    first.id = 'a'
    const second = document.createElement('button')
    second.id = 'b'
    document.body.append(first, second)

    startTracking()
    tabTo(first)
    tabTo(second)
    tabTo(first)
    tabTo(second)

    const history = getHistory()
    expect(history).toHaveLength(4)
    expect(history[3].focusSignal).toBe('keyboard-loop')
    expect(history[3].keyboardTrapLikely).toBe(true)
    expect(history[3].keyboardDirection).toBe('forward')
    expect(detectKeyboardTrap()).toBe(true)
  })

  it('Shift+Tab vers element visite ne devient pas automatiquement une boucle', () => {
    const first = document.createElement('button')
    first.id = 'a'
    const second = document.createElement('button')
    second.id = 'b'
    document.body.append(first, second)

    startTracking()
    tabTo(first)
    tabTo(second)
    tabTo(first, true)

    const history = getHistory()
    expect(history).toHaveLength(3)
    expect(history[2].keyboardDirection).toBe('backward')
    expect(history[2].focusSignal).toBe('keyboard-return')
    expect(history[2].focusSignal).not.toBe('keyboard-loop')
    expect(history[2].keyboardTrapLikely).toBe(true)
  })

  it('signale pointer et n active pas keyboardTrapLikely', () => {
    const first = document.createElement('button')
    first.id = 'a'
    document.body.append(first)

    startTracking()
    pointerFocusTo(first)

    const history = getHistory()
    expect(history).toHaveLength(1)
    expect(history[0].focusSignal).toBe('pointer')
    expect(history[0].keyboardTrapLikely).toBe(false)
    expect(detectKeyboardTrap()).toBe(false)
  })

  it('signale programmatic et n active pas keyboardTrapLikely', () => {
    const first = document.createElement('button')
    first.id = 'a'
    document.body.append(first)

    startTracking()
    programmaticFocusTo(first)

    const history = getHistory()
    expect(history).toHaveLength(1)
    expect(history[0].focusSignal).toBe('programmatic')
    expect(history[0].keyboardTrapLikely).toBe(false)
    expect(detectKeyboardTrap()).toBe(false)
  })

  it('oublie les repetitions precedentes apres un focus par pointeur', () => {
    const first = document.createElement('button')
    first.id = 'a'
    const second = document.createElement('button')
    second.id = 'b'
    const third = document.createElement('button')
    third.id = 'c'
    document.body.append(first, second, third)

    startTracking()
    tabTo(first)
    tabTo(second)
    pointerFocusTo(third)
    tabTo(first)

    const history = getHistory()
    expect(history).toHaveLength(4)
    expect(history[2].focusSignal).toBe('pointer')
    expect(history[3].focusSignal).toBeUndefined()
    expect(history[3].keyboardTrapLikely).toBe(false)
  })

  it('ne signale pas un retour apres plus de cinq tabulations de progression', () => {
    const elements = Array.from({ length: 7 }, (_, index) => {
      const button = document.createElement('button')
      button.id = String.fromCharCode(97 + index)
      return button
    })
    document.body.append(...elements)

    startTracking()
    for (const element of elements) {
      tabTo(element)
    }
    tabTo(elements[0])

    const history = getHistory()
    expect(history).toHaveLength(8)
    expect(history[7].element.selector).toBe('#a')
    expect(history[7].focusSignal).toBeUndefined()
    expect(history[7].keyboardTrapLikely).toBe(false)
  })
})
