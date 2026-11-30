import { describe, expect, it } from 'vitest'
import { claudeTookHookAnswer } from './claude-tool-result-close'

const REASON = 'not needed'

describe('claudeTookHookAnswer', () => {
  it('credits a Claude 2.1.332 wrapped hook deny only when the reason is the one Orca sent', () => {
    expect(
      claudeTookHookAnswer(
        {
          hookDecision: null,
          result: { isError: true, text: 'Permission denied for Bash: not needed' }
        },
        'deny',
        REASON
      )
    ).toBe(true)
    expect(
      claudeTookHookAnswer(
        {
          hookDecision: null,
          result: { isError: true, text: 'Permission denied for Bash: use something else' }
        },
        'deny',
        REASON
      )
    ).toBe(false)
  })
})
