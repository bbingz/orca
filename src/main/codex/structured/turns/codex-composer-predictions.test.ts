import { describe, expect, it, vi } from 'vitest'
import type { CodexSession } from '../session-lifecycle/codex-structured-session-state'
import { CodexComposerPredictions } from './codex-composer-predictions'

const SESSION_ID = 'session-1'
const THREAD_ID = 'thread-1'
const TURN_ID = 'turn-9'

function harness() {
  const request = vi.fn(async () => ({
    responseId: 'resp-1',
    text: 'Continue to step two'
  }))
  const setPromptSuggestion = vi.fn()
  const session = {
    threadId: THREAD_ID,
    ended: false,
    dispatchPending: false,
    activeTurnIds: new Set<string>(),
    connection: { request },
    events: { setPromptSuggestion }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: predictions reads only these session fields.
  const sessions = new Map([[SESSION_ID, session]]) as ReadonlyMap<string, CodexSession>
  const predictions = new CodexComposerPredictions(sessions, () => ({
    promptSuggestions: () => true
  }))
  return { predictions, request, setPromptSuggestion, session }
}

describe('Codex composer predictions', () => {
  it('samples a turn that finished hidden once the chat is shown again', async () => {
    const { predictions, request, setPromptSuggestion, session } = harness()
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: observe reads threadId plus the completion event.
    predictions.observe(session as unknown as CodexSession, {
      sessionId: SESSION_ID,
      threadId: THREAD_ID,
      method: 'turn/completed',
      params: { turn: { id: TURN_ID, status: 'completed' } }
    })
    expect(request).not.toHaveBeenCalled()

    predictions.interestChanged(SESSION_ID, true)

    await vi.waitFor(() => {
      expect(setPromptSuggestion).toHaveBeenCalledWith({
        id: 'resp-1',
        text: 'Continue to step two'
      })
    })
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith(
      'thread/sample',
      expect.objectContaining({
        threadId: THREAD_ID,
        expectedTurnId: TURN_ID,
        threadSource: 'composer_predictions',
        turnTrigger: 'composer_predictions'
      }),
      { timeoutMs: 45_000 }
    )
  })
})
