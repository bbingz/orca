// @vitest-environment happy-dom
import { Editor } from '@tiptap/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nativeChatPromptExtensions } from '../native-chat-prompt-extensions'
import { configureComposerMarkdown } from './native-chat-composer-markdown'

function mountStyledEditor(): {
  editor: Editor
  element: HTMLDivElement
  stylingMetas: unknown[]
  cleanup: () => void
} {
  const element = document.createElement('div')
  document.body.appendChild(element)
  const stylingMetas: unknown[] = []
  let stylingPlugin: Editor['state']['plugins'][number] | undefined
  const editor = new Editor({
    element,
    extensions: nativeChatPromptExtensions(),
    onTransaction: ({ transaction }) => {
      if (!stylingPlugin) {
        return
      }
      const meta = transaction.getMeta(stylingPlugin)
      if (meta !== undefined) {
        stylingMetas.push(meta)
      }
    }
  })
  stylingPlugin = editor.state.plugins.find((plugin) => {
    const key = Reflect.get(plugin, 'key')
    return typeof key === 'string' && key.startsWith('nativeChatMarkdownStyling$')
  })
  configureComposerMarkdown(editor, { enabled: true, colorScheme: 'light', onPickLanguage: null })
  return {
    editor,
    element,
    stylingMetas,
    cleanup: () => {
      editor.destroy()
      element.remove()
    }
  }
}

describe('NativeChatComposerMarkdown IME composition guard', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('defers the compositionend redraw when a new composition starts before the timeout (#72745)', async () => {
    const { editor, stylingMetas, cleanup } = mountStyledEditor()
    try {
      await vi.runAllTimersAsync()
      stylingMetas.length = 0
      const { view } = editor

      // First syllable composition: inserts opening Markdown bold around Korean text.
      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      expect(view.composing).toBe(true)
      view.dispatch(view.state.tr.insertText('**한', 1).setMeta('composition', 1))
      view.dom.dispatchEvent(new CompositionEvent('compositionend', { data: '한' }))

      // Second syllable starts before the compositionend setTimeout fires.
      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      expect(view.composing).toBe(true)
      await vi.advanceTimersByTimeAsync(0)
      expect(stylingMetas).toEqual([])

      // Once the second composition finishes and no new composition is active, redraw runs.
      view.dispatch(view.state.tr.insertText('글**', 4).setMeta('composition', 2))
      view.dom.dispatchEvent(new CompositionEvent('compositionend', { data: '글' }))
      await vi.advanceTimersByTimeAsync(0)
      expect(view.composing).toBe(false)
      expect(stylingMetas).toEqual(['edited'])
      expect(view.dom.querySelector('.nc-md-strong')).not.toBeNull()
    } finally {
      cleanup()
    }
  })

  it('preserves a deferred full redraw across back-to-back compositions and defers mid-composition reconfiguration', async () => {
    const { editor, stylingMetas, cleanup } = mountStyledEditor()
    try {
      await vi.runAllTimersAsync()
      stylingMetas.length = 0
      const { view } = editor

      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      expect(view.composing).toBe(true)
      // Reconfiguring colorScheme mid-composition must defer until composition ends.
      configureComposerMarkdown(editor, {
        enabled: true,
        colorScheme: 'dark',
        onPickLanguage: null
      })
      await Promise.resolve()
      expect(stylingMetas).toEqual([])

      view.dom.dispatchEvent(new CompositionEvent('compositionend', { data: '가' }))
      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      await vi.advanceTimersByTimeAsync(0)
      expect(stylingMetas).toEqual([])

      view.dom.dispatchEvent(new CompositionEvent('compositionend', { data: '나' }))
      await vi.advanceTimersByTimeAsync(0)
      expect(stylingMetas).toEqual([true])
    } finally {
      cleanup()
    }
  })

  it('redraws once after a single composition completes and coalesces queued timeouts', async () => {
    const { editor, stylingMetas, cleanup } = mountStyledEditor()
    try {
      await vi.runAllTimersAsync()
      stylingMetas.length = 0
      const { view } = editor

      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      view.dispatch(view.state.tr.insertText('**안**', 1).setMeta('composition', 1))
      expect(view.dom.querySelector('.nc-md-strong')).toBeNull()
      view.dom.dispatchEvent(new CompositionEvent('compositionend', { data: '안' }))
      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      view.dom.dispatchEvent(new CompositionEvent('compositionend', { data: '' }))
      await vi.advanceTimersByTimeAsync(0)
      expect(stylingMetas).toEqual(['edited'])
      expect(view.dom.querySelector('.nc-md-strong')).not.toBeNull()
    } finally {
      cleanup()
    }
  })

  it('keeps existing decorations when disabled mid-composition and flushes on compositionend', async () => {
    const { editor, stylingMetas, cleanup } = mountStyledEditor()
    try {
      await vi.runAllTimersAsync()
      const { view } = editor
      view.dispatch(view.state.tr.insertText('**abc**', 1))
      expect(view.dom.querySelector('.nc-md-strong')).not.toBeNull()
      stylingMetas.length = 0

      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      configureComposerMarkdown(editor, {
        enabled: false,
        colorScheme: 'light',
        onPickLanguage: null
      })
      view.dispatch(view.state.tr.insertText('가', 8).setMeta('composition', 1))
      await Promise.resolve()
      expect(stylingMetas).toEqual([])
      expect(view.dom.querySelector('.nc-md-strong')).not.toBeNull()

      view.dom.dispatchEvent(new CompositionEvent('compositionend', { data: '가' }))
      await vi.advanceTimersByTimeAsync(0)
      expect(stylingMetas).toEqual([true])
      expect(view.dom.querySelector('.nc-md-strong')).toBeNull()
    } finally {
      cleanup()
    }
  })

  it('defers the initial mount microtask when composing starts immediately', async () => {
    const { editor, stylingMetas, cleanup } = mountStyledEditor()
    try {
      // Clear only the synchronous configureComposerMarkdown dispatch; init microtask is still pending.
      stylingMetas.length = 0
      const { view } = editor
      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      await Promise.resolve()
      expect(stylingMetas).toEqual([])

      view.dom.dispatchEvent(new CompositionEvent('compositionend', { data: '가' }))
      await vi.advanceTimersByTimeAsync(0)
      expect(stylingMetas).toEqual([true])
    } finally {
      cleanup()
    }
  })

  it('flushes deferred styling if blur interrupts a back-to-back composition without compositionend', async () => {
    const { editor, stylingMetas, cleanup } = mountStyledEditor()
    try {
      await vi.runAllTimersAsync()
      stylingMetas.length = 0
      const { view } = editor

      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      view.dispatch(view.state.tr.insertText('**한**', 1).setMeta('composition', 1))
      view.dom.dispatchEvent(new CompositionEvent('compositionend', { data: '한' }))
      view.dom.dispatchEvent(new CompositionEvent('compositionstart'))
      await vi.advanceTimersByTimeAsync(0)
      expect(view.dom.querySelector('.nc-md-strong')).toBeNull()

      // Simulate blur without a matching compositionend for the interrupted second composition.
      view.dom.dispatchEvent(new FocusEvent('blur'))
      expect(stylingMetas).toContain('edited')
      expect(view.dom.querySelector('.nc-md-strong')).not.toBeNull()
    } finally {
      cleanup()
    }
  })
})
