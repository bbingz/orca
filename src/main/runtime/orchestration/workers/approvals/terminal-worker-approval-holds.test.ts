import { afterEach, describe, expect, it } from 'vitest'
import type { AgentHookEventPayload } from '../../../../../shared/agent-hook-listener/listener-event'
import type { ClaudePermissionHoldEnd } from '../../../../agent-hooks/server/claude-permission-hook-hold'
import { OrchestrationDb } from '../../db/orchestration-db'
import { TerminalWorkerApprovalHolds } from './terminal-worker-approval-holds'

const PANE = 'pane-1'
const HANDLE = 'term_worker'

class OpenApprovalIds extends TerminalWorkerApprovalHolds {
  openApprovalId(): string {
    const ids = [...this.byApprovalId.keys()]
    if (ids.length !== 1 || !ids[0]) {
      throw new Error(`expected one open approval, saw ${ids.length}`)
    }
    return ids[0]
  }
}

function leadPermissionEvent(toolUseId = 'toolu_bash_1'): AgentHookEventPayload {
  return {
    paneKey: PANE,
    connectionId: null,
    toolUseId,
    hookEventName: 'PermissionRequest',
    providerSession: {
      key: 'session_id',
      id: 'sess_1',
      transcriptPath: '/tmp/claude-transcript.jsonl'
    },
    payload: {
      state: 'blocked',
      prompt: '',
      toolName: 'Bash',
      toolInput: 'ls'
    }
  }
}

function messageBodies(database: OrchestrationDb): string[] {
  const rows = database.db.prepare('SELECT body FROM messages').all()
  const bodies: string[] = []
  for (const row of rows) {
    if (typeof row === 'object' && row !== null && 'body' in row && typeof row.body === 'string') {
      bodies.push(row.body)
    }
  }
  return bodies
}

async function waitForMail(database: OrchestrationDb): Promise<string[]> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const bodies = messageBodies(database)
    if (bodies.length > 0) {
      return bodies
    }
    await new Promise((resolve) => setImmediate(resolve))
  }
  return messageBodies(database)
}

describe('TerminalWorkerApprovalHolds', () => {
  let db: OrchestrationDb | undefined

  afterEach(() => {
    db?.close()
    db = undefined
  })

  it('tells the coordinator to answer in the terminal when a lead dialog is still up at the hold budget', async () => {
    const database = new OrchestrationDb(':memory:')
    db = database
    const run = database.createRun({
      objective: 'lead approval',
      coordinatorHandle: null,
      coordinatorPaneKey: null
    })
    const task = database.createTask({ runId: run.id, spec: 'run a command' })
    const dispatch = database.createDispatchContext({
      taskId: task.id,
      assigneeHandle: HANDLE,
      assigneePaneKey: PANE,
      creator: { kind: 'system' },
      maxDepth: Number.MAX_SAFE_INTEGER
    })
    let end: ((why: ClaudePermissionHoldEnd) => void) | undefined
    const holds = new OpenApprovalIds({
      getDb: () => database,
      isWaitingForMail: () => false,
      notify: () => {},
      resolveWorker: () => ({ db: database, handle: HANDLE, dispatch }),
      canAnswerPane: () => true,
      processIncarnation: () => 'inc-1',
      readScreen: () => ['Do you want to proceed?', '1. Yes', 'Esc to cancel'],
      readToolRecord: async () => ({ hookDecision: null, result: null }),
      now: () => 1_700_000_000_000,
      setTimer: () => ({ cancel() {} })
    })

    expect(
      holds.admit({
        event: leadPermissionEvent(),
        promptId: 'prompt-1',
        openChannel: () => ({
          answer: async () => true,
          onEnd: (listener) => {
            end = listener
          }
        })
      })
    ).toBe(true)
    holds.markReported(holds.openApprovalId())
    if (!end) {
      throw new Error('budget listener was not registered')
    }
    end('budget')

    const [body] = await waitForMail(database)
    expect(body).toContain(
      "Closed for Orca; a person must answer it in the worker's terminal: approval "
    )
    expect(body).toContain(' of worker term_worker (Allow Bash?).')
    expect(body).toContain("Tell the user to answer it in the worker's terminal.")
  })

  it('frees the pane before the budget transcript read so the next lead prompt is admitted', () => {
    const database = new OrchestrationDb(':memory:')
    db = database
    const run = database.createRun({
      objective: 'lead approval',
      coordinatorHandle: null,
      coordinatorPaneKey: null
    })
    const task = database.createTask({ runId: run.id, spec: 'run a command' })
    const dispatch = database.createDispatchContext({
      taskId: task.id,
      assigneeHandle: HANDLE,
      assigneePaneKey: PANE,
      creator: { kind: 'system' },
      maxDepth: Number.MAX_SAFE_INTEGER
    })
    let releaseRead = (): void => {}
    const transcript = new Promise<{ hookDecision: null; result: null }>((resolve) => {
      releaseRead = () => resolve({ hookDecision: null, result: null })
    })
    let end: ((why: ClaudePermissionHoldEnd) => void) | undefined
    const holds = new OpenApprovalIds({
      getDb: () => database,
      isWaitingForMail: () => false,
      notify: () => {},
      resolveWorker: () => ({ db: database, handle: HANDLE, dispatch }),
      canAnswerPane: () => true,
      processIncarnation: () => 'inc-1',
      readScreen: () => ['Do you want to proceed?', '1. Yes', 'Esc to cancel'],
      readToolRecord: () => transcript,
      now: () => 1_700_000_000_000,
      setTimer: () => ({ cancel() {} })
    })
    const channel = (onEnd: (listener: (why: ClaudePermissionHoldEnd) => void) => void) => ({
      answer: async () => true,
      onEnd
    })

    expect(
      holds.admit({
        event: leadPermissionEvent(),
        promptId: 'prompt-1',
        openChannel: () =>
          channel((listener) => {
            end = listener
          })
      })
    ).toBe(true)
    holds.markReported(holds.openApprovalId())
    if (!end) {
      throw new Error('budget listener was not registered')
    }
    end('budget')

    expect(messageBodies(database).join('\n')).toContain(
      "Tell the user to answer it in the worker's terminal."
    )
    expect(
      holds.admit({
        event: leadPermissionEvent('toolu_bash_2'),
        promptId: 'prompt-2',
        openChannel: () => channel(() => {})
      })
    ).toBe(true)
    releaseRead()
  })
})
