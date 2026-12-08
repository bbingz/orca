import { z } from 'zod'
import type { AgentSessionContextUsage } from '../../../shared/agent-session/conversation-context/agent-session-context-usage'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

const tokenCount = lazyZodSchema(() => z.number().int().nonnegative())
// response_completed.usage sums every server-side search iteration.
const liveContextSchema = lazyZodSchema(() =>
  z.looseObject({
    _meta: z.looseObject({ totalTokens: tokenCount }).nullish()
  })
)

export function grokLiveContextUsage(
  params: unknown,
  at: number
): AgentSessionContextUsage | undefined {
  const parsed = liveContextSchema.safeParse(params)
  const tokens = parsed.success ? parsed.data._meta?.totalTokens : undefined
  return tokens === undefined
    ? undefined
    : {
        used: {
          kind: 'estimate',
          capturedAt: at,
          usage: {
            inputTokens: tokens,
            outputTokens: 0,
            cacheReadInputTokens: 0,
            cacheCreationInputTokens: 0
          }
        }
      }
}
