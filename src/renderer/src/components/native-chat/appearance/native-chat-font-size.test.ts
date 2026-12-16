import { describe, expect, it } from 'vitest'
import { chatFontSizeForAction, nativeChatOwnsFontZoom } from './native-chat-font-size'

describe('nativeChatOwnsFontZoom', () => {
  it('owns chat font zoom when Match terminal interface is off', () => {
    expect(nativeChatOwnsFontZoom(undefined)).toBe(true)
    expect(nativeChatOwnsFontZoom({})).toBe(true)
    expect(nativeChatOwnsFontZoom({ matchTerminalInterface: false })).toBe(true)
  })

  it('releases the zoom chord when Match terminal interface is on', () => {
    expect(nativeChatOwnsFontZoom({ matchTerminalInterface: true })).toBe(false)
  })
})

describe('chatFontSizeForAction', () => {
  it('leaves appearance unchanged when matching the terminal interface', () => {
    const appearance = { matchTerminalInterface: true as const, fontSize: 16 }
    expect(chatFontSizeForAction(appearance, 'increase')).toBe(appearance)
    expect(chatFontSizeForAction(appearance, 'decrease')).toBe(appearance)
    expect(chatFontSizeForAction(appearance, 'reset')).toBe(appearance)
  })

  it('steps chat font size when matching is off', () => {
    const next = chatFontSizeForAction({ fontSize: 16 }, 'increase')
    expect(next?.fontSize).toBe(17)
    expect(next?.matchTerminalInterface).toBeUndefined()
  })
})
