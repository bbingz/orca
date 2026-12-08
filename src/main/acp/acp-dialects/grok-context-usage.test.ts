import { expect, it } from 'vitest'
import { AcpTimelineTranslator } from '../timeline/acp-timeline-translator'
import { GROK_ACP_DIALECT } from './grok-dialect'

function occupancy(events: readonly { type: string; usage?: { used?: unknown } }[]) {
  return events.flatMap((event) => (event.type === 'context.usage' ? [event.usage?.used] : []))
}

const LIVE_OCCUPANCY = {
  kind: 'estimate',
  capturedAt: 2,
  usage: {
    inputTokens: 103795,
    outputTokens: 0,
    cacheReadInputTokens: 0,
    cacheCreationInputTokens: 0
  }
}

function occupy(method: string) {
  const lane = new AcpTimelineTranslator({ sessionId: 'session-1', dialect: GROK_ACP_DIALECT })
  lane.openPrompt('prompt-1', 1)
  return [
    ...lane.notification(
      method,
      {
        sessionId: 'session-1',
        update: {
          sessionUpdate: 'agent_message_chunk',
          content: { type: 'text', text: 'done' }
        },
        _meta: { totalTokens: 103795, promptId: 'prompt-1' }
      },
      2
    ),
    ...lane.notification(
      '_x.ai/session_notification',
      {
        sessionId: 'session-1',
        update: {
          sessionUpdate: 'response_completed',
          usage: {
            input_tokens: 30898,
            output_tokens: 12,
            cache_read_input_tokens: 289280,
            cache_creation_input_tokens: 0
          }
        }
      },
      3
    )
  ]
}

it('uses Grok _meta.totalTokens for context occupancy, not response_completed billing', () => {
  expect(occupancy(occupy('session/update'))).toEqual([LIVE_OCCUPANCY])
  expect(occupancy(occupy('x.ai/session/update'))).toEqual([LIVE_OCCUPANCY])
})
