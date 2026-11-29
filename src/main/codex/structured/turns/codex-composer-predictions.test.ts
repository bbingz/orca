import { describe, expect, it, vi } from 'vitest'
import type { CodexSession } from '../session-lifecycle/codex-structured-session-state'
import { CodexComposerPredictions } from './codex-composer-predictions'

const SESSION_ID = 'session-1'
const THREAD_ID = 'thread-1'
const TURN_ID = 'turn-9'

function harness(requestImpl?: () => Promise<unknown>) {
  const request = vi.fn(
    requestImpl ??
      (async () => ({
        responseId: 'resp-1',
        text: 'Continue to step two'
      }))
  )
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
  const codexSession = session as unknown as CodexSession
  const sessions = new Map<string, CodexSession>([[SESSION_ID, codexSession]])
  const predictions = new CodexComposerPredictions(sessions, () => ({
    promptSuggestions: () => true
  }))
  return { predictions, request, setPromptSuggestion, session: codexSession }
}

describe('Codex composer predictions', () => {
  it('samples a turn that finished hidden once the chat is shown again', async () => {
    const { predictions, request, setPromptSuggestion, session } = harness()
    predictions.observe(session, {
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

  it('samples a remembered turn only once when the chat is shown again', async () => {
    const { predictions, request, setPromptSuggestion, session } = harness()
    predictions.observe(session, {
      sessionId: SESSION_ID,
      threadId: THREAD_ID,
      method: 'turn/completed',
      params: { turn: { id: TURN_ID, status: 'completed' } }
    })

    predictions.interestChanged(SESSION_ID, true)
    predictions.interestChanged(SESSION_ID, false)
    predictions.interestChanged(SESSION_ID, true)

    expect(request).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(setPromptSuggestion).toHaveBeenCalledTimes(1))
    predictions.interestChanged(SESSION_ID, true)
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('drops an in-flight sample when a newer turn starts', async () => {
    let finish: (value: unknown) => void = () => {}
    const { predictions, request, setPromptSuggestion, session } = harness(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    predictions.observe(session, {
      sessionId: SESSION_ID,
      threadId: THREAD_ID,
      method: 'turn/completed',
      params: { turn: { id: TURN_ID, status: 'completed' } }
    })
    predictions.interestChanged(SESSION_ID, true)
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1))

    predictions.observe(session, {
      sessionId: SESSION_ID,
      threadId: THREAD_ID,
      method: 'turn/started',
      params: {}
    })
    expect(setPromptSuggestion).toHaveBeenCalledWith(null)

    finish({ responseId: 'resp-late', text: 'Stale next step' })
    await new Promise((resolve) => queueMicrotask(() => queueMicrotask(resolve)))

    expect(setPromptSuggestion).not.toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Stale next step' })
    )
  })
})
