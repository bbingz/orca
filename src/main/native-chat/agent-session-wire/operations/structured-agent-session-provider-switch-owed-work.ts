// Determine whether child work or owed wake-ups block an in-chat harness switch.

import { agentSessionLeaseOwnerVerdict } from '../../../../shared/agent-session/lifecycle/leases/agent-session-lease-adjudication'
import type { AgentChildWorkView } from '../../../../shared/agent-status/child-work/agent-status-child-work-view'
import type { StructuredAgentSessionHostSession } from '../host/structured-agent-session-host-types'
import { structuredAgentSessionChildOwesWakeUp } from '../recovery/structured-agent-session-outgrown-child'
import type { StructuredAgentSessionMutationContext } from './structured-agent-session-mutation-context'

type ProviderSwitchChildWorkContext = Pick<
  StructuredAgentSessionMutationContext,
  'readChildWork' | 'childWorkOpen'
> & {
  deps: Pick<StructuredAgentSessionMutationContext['deps'], 'store'>
}

const isLiveChildReady = (
  session: StructuredAgentSessionHostSession,
  child: StructuredAgentSessionHostSession['child']
): child is NonNullable<StructuredAgentSessionHostSession['child']> =>
  child !== null && session.child === child && child.phase !== 'starting' && !child.close

/** An exited agent cannot run the wake-up turn its settled child work waits for. */
export function wakeUpChildWork(
  context: ProviderSwitchChildWorkContext,
  sessionId: string,
  session: StructuredAgentSessionHostSession
): AgentChildWorkView[] | undefined {
  const record = session.child === null ? context.deps.store.getRecord(sessionId) : null
  return record && agentSessionLeaseOwnerVerdict(record.lease) === 'exited'
    ? undefined
    : context.readChildWork(sessionId)
}

/** A live child that hit a usage limit or signed out cannot finish in-process subagents or run wake-ups. */
export function createSpentLiveChildReader(
  session: StructuredAgentSessionHostSession
): () => Promise<boolean> {
  let cached:
    | { child: NonNullable<StructuredAgentSessionHostSession['child']>; spent: Promise<boolean> }
    | undefined
  return () => {
    const { child } = session
    if (!isLiveChildReady(session, child)) {
      return Promise.resolve(false)
    }
    if (cached?.child !== child) {
      cached = {
        child,
        spent: session.journal.reads
          .outgrownChild({ fence: child.fence })
          .then(
            (facts) => isLiveChildReady(session, child) && (facts.usageLimited || facts.signedOut)
          )
      }
    }
    return cached.spent
  }
}

export async function childWorkOpenForProviderSwitch(
  context: Pick<StructuredAgentSessionMutationContext, 'childWorkOpen'>,
  sessionId: string,
  isSpent: () => Promise<boolean>
): Promise<boolean> {
  return (
    context.childWorkOpen(sessionId) &&
    (!(await isSpent()) || context.childWorkOpen(sessionId, 'non-agent'))
  )
}

export async function childWorkOwesWakeUpForProviderSwitch(
  context: ProviderSwitchChildWorkContext,
  sessionId: string,
  session: StructuredAgentSessionHostSession,
  newestTurnCompletedAt: number | undefined,
  isSpent: () => Promise<boolean>
): Promise<boolean> {
  return (
    structuredAgentSessionChildOwesWakeUp(
      newestTurnCompletedAt,
      wakeUpChildWork(context, sessionId, session)
    ) && !(await isSpent())
  )
}
