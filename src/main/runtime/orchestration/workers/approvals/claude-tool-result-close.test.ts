import { describe, expect, it } from 'vitest'
import { claudeTookHookAnswer } from './claude-tool-result-close'

const REASON = 'not needed'

describe('claudeTookHookAnswer', () => {
  it('credits a wrapped hook deny only for this prompt tool and the reason Orca sent', () => {
    const wrapped = {
      hookDecision: null,
      result: { isError: true, text: 'Permission denied for Bash: not needed' }
    } as const
    expect(claudeTookHookAnswer(wrapped, 'deny', REASON, 'Bash')).toBe(true)
    expect(claudeTookHookAnswer(wrapped, 'deny', REASON, 'mcp__runner__exec')).toBe(false)
    expect(
      claudeTookHookAnswer(
        {
          hookDecision: null,
          result: { isError: true, text: 'Permission denied for Bash: use something else' }
        },
        'deny',
        REASON,
        'Bash'
      )
    ).toBe(false)
  })
})
