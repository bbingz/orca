import { describe, expect, it } from 'vitest'
import {
  isNativeChatVisualFileName,
  parseNativeChatVisualDirectiveLine
} from './native-chat-visual-directive'

describe('native chat visual file names', () => {
  it('accepts a Unicode html basename and still rejects a path or device name', () => {
    expect(isNativeChatVisualFileName('行程地图.html')).toBe(true)
    expect(isNativeChatVisualFileName('trip-map.html')).toBe(true)
    expect(
      parseNativeChatVisualDirectiveLine('::orca-visual{file="行程地图.html" title="行程地图"}')
    ).toEqual({ file: '行程地图.html', title: '行程地图' })

    expect(isNativeChatVisualFileName('行程地图.HTML')).toBe(false)
    expect(isNativeChatVisualFileName('../行程地图.html')).toBe(false)
    expect(isNativeChatVisualFileName('foo/bar.html')).toBe(false)
    expect(isNativeChatVisualFileName('foo\\bar.html')).toBe(false)
    expect(isNativeChatVisualFileName('con.html')).toBe(false)
    expect(isNativeChatVisualFileName('a..b.html')).toBe(false)
  })
})
