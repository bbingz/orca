// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { withPastedLinks } from './native-chat-pasted-links'

describe('withPastedLinks', () => {
  it('keeps a pasted link when the href starts with a non-breaking space', () => {
    expect(withPastedLinks('example', '<a href="\u00a0https://example.com">example</a>')).toBe(
      '[example](https://example.com)'
    )
  })

  it('drops a trailing non-breaking space instead of encoding it into the path', () => {
    expect(withPastedLinks('example', '<a href="https://example.com/docs\u00a0">example</a>')).toBe(
      '[example](https://example.com/docs)'
    )
  })
})
