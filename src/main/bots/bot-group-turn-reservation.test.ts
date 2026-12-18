import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import { agentSessionFailureFact } from '../../shared/agent-session/failures/agent-session-failure'
import type { AgentJournalSubmission } from '../../shared/agent-session/journal/agent-session-journal-types'
import { DISPATCH_REJECTED_CANCELLED } from '../../shared/agent-session/requests/structured-agent-session-dispatch-rejection'
import { indexBotGroupTurnStretches } from '../../shared/bots/bot-group-journal'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { runtimeBotGroups } from './bot-group-runtime'
import { reserveGroupTurns } from './bot-group-turn-reservation'
import { journalSubmission } from './bot-journal-submission.test-fixture'

const journal = vi.hoisted(() => vi.fn())
vi.mock('./bot-structured-host', async (load) => ({
  ...(await load<Record<string, unknown>>()),
  requireStructuredHost: async () => ({
    journalReads: () => ({ operationWindow: journal })
  })
}))

const SESSION_A = 'bot-group-member-alpha'
const SESSION_B = 'bot-group-member-beta'
const BOT_A = {
  id: 'bot-a',
  name: 'Alpha',
  avatar: null,
  agent: 'codex'
} as const
const BOT_B = {
  id: 'bot-b',
  name: 'Beta',
  avatar: null,
  agent: 'claude'
} as const

function setupRoom() {
  const directory = mkdtempSync(join(tmpdir(), 'orca-group-reservation-'))
  const db = new OrchestrationDb(join(directory, 'orchestration.db'))
  onTestFinished(() => {
    db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const runtime = {
    getOrchestrationDb: () => db,
    bots: {
      assertEnabled: () => {},
      list: () => [BOT_A, BOT_B]
    },
    notifyBotGroupsChanged: () => {}
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: reservation only reads these runtime ports.
  const groups = runtimeBotGroups(runtime as unknown as OrcaRuntimeService)
  const group = {
    id: 'room-1',
    name: 'Design',
    hostId: 'local' as const,
    revision: 1,
    folder: '/work/design',
    folderWorkspaceId: 'folder:design',
    createdAt: 0,
    members: [
      { botId: BOT_A.id, sessionId: SESSION_A },
      { botId: BOT_B.id, sessionId: SESSION_B }
    ],
    replyMode: { kind: 'mentions' as const }
  }
  groups.store.put(group)
  groups.store.append({
    id: 'post-1',
    groupId: group.id,
    author: { kind: 'owner' },
    text: '@Beta initial question',
    createdAt: 1,
    turns: [
      {
        operationId: 'op-b-1',
        botId: BOT_B.id,
        botName: BOT_B.name,
        avatar: null,
        agent: BOT_B.agent,
        sessionId: SESSION_B,
        reply: 'Initial answer'
      }
    ]
  })
  groups.store.append({
    id: 'post-2',
    groupId: group.id,
    author: { kind: 'owner' },
    text: '@Alpha discuss the proposal',
    createdAt: 2,
    turns: [
      {
        operationId: 'op-a-2',
        botId: BOT_A.id,
        botName: BOT_A.name,
        avatar: null,
        agent: BOT_A.agent,
        sessionId: SESSION_A,
        reply: 'Proposal from Alpha'
      }
    ]
  })
  groups.store.append({
    id: 'post-3',
    groupId: group.id,
    author: { kind: 'owner' },
    text: '@Beta what do you think?',
    createdAt: 3,
    turns: [
      {
        operationId: 'op-b-3',
        botId: BOT_B.id,
        botName: BOT_B.name,
        avatar: null,
        agent: BOT_B.agent,
        sessionId: SESSION_B
      }
    ]
  })
  return { groups, group }
}

async function reserveBetaContext(submissions: readonly AgentJournalSubmission[]) {
  const { groups, group } = setupRoom()
  journal.mockResolvedValueOnce({ snapshot: { items: [], submissions } })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: reserveGroupTurns only reads id, name, avatar, and agent.
  const bots = [BOT_A, BOT_B] as unknown as Parameters<typeof reserveGroupTurns>[3]
  const { contexts } = await reserveGroupTurns(
    groups,
    group,
    undefined,
    bots,
    [BOT_B.id],
    () => 'op-b-4'
  )
  return { context: JSON.parse(contexts.get('op-b-4')!), groups }
}

it('includes unread room history when the previous mention was cancelled before reaching the agent', async () => {
  const submission = journalSubmission({
    clientMessageId: 'op-b-3',
    dispatchState: 'rejected',
    reason: DISPATCH_REJECTED_CANCELLED,
    rejection: agentSessionFailureFact('cancelled', { neverReachedAgent: true }),
    answeredInTurn: null
  })
  const { context, groups } = await reserveBetaContext([submission])
  expect(context).toEqual([
    { author: { kind: 'owner' }, text: '@Alpha discuss the proposal' },
    { author: { kind: 'bot', id: 'bot-a', name: 'Alpha' }, text: 'Proposal from Alpha' },
    { author: { kind: 'owner' }, text: '@Beta what do you think?' }
  ])
  expect(groups.store.get('room-1').replyMode).toEqual({ kind: 'mentions' })
  expect(groups.store.message('post-3')?.turns[0]?.error).toBeUndefined()
  expect(
    indexBotGroupTurnStretches({ items: [], submissions: [submission] })('op-b-3')
  ).toStrictEqual({
    items: []
  })
})

it('does not resend history when the previous mention was accepted, unverified-rejected, pending, or retried and accepted', async () => {
  const cases: readonly (readonly [string, readonly AgentJournalSubmission[]])[] = [
    [
      'accepted',
      [
        journalSubmission({
          clientMessageId: 'op-b-3',
          dispatchState: 'accepted',
          answeredInTurn: { turnItemId: 'turn-3', via: 'start' }
        })
      ]
    ],
    [
      'rejected without neverReachedAgent',
      [
        journalSubmission({
          clientMessageId: 'op-b-3',
          dispatchState: 'rejected',
          reason: DISPATCH_REJECTED_CANCELLED,
          rejection: { kind: 'cancelled' },
          answeredInTurn: null
        })
      ]
    ],
    [
      'pending',
      [
        journalSubmission({
          clientMessageId: 'op-b-3',
          dispatchState: 'pending',
          resolvedAt: null
        })
      ]
    ],
    [
      'retried queued card accepted on latest attempt',
      [
        journalSubmission({
          clientMessageId: 'op-b-3-try-1',
          queuedMessageId: 'op-b-3',
          dispatchState: 'rejected',
          reason: DISPATCH_REJECTED_CANCELLED,
          rejection: agentSessionFailureFact('cancelled', { neverReachedAgent: true }),
          answeredInTurn: null
        }),
        journalSubmission({
          clientMessageId: 'op-b-3-try-2',
          queuedMessageId: 'op-b-3',
          dispatchState: 'accepted',
          answeredInTurn: { turnItemId: 'turn-3', via: 'start' }
        })
      ]
    ]
  ]
  for (const [label, submissions] of cases) {
    const { context } = await reserveBetaContext(submissions)
    expect(context, label).toEqual([])
  }
})
