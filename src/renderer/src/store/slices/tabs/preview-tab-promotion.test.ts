import { afterEach, describe, expect, it, vi } from 'vitest'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { provideServerLayoutApplyRoutes } from '@/runtime/workspace-layout/server/server-layout-apply-routes'
import {
  _resetLayoutFramePositionForTests,
  noteLayoutFramePosition
} from '@/runtime/workspace-layout/frames/layout-frame-position'
import type { LayoutApplyReply } from '../../../../../shared/workspace-layout/workspace-layout-command-types'
import { makeWorktree } from '../worktrees/worktree.test-fixture'
import { createTestStore } from '../../testing/app-store-test-fixture'
import { endsPreviewHere } from './preview-tab-promotion'

const rpc = vi.hoisted(
  (): {
    calls: { target: unknown; method: string; params: unknown }[]
    replies: ((reply: LayoutApplyReply) => void)[]
  } => ({ calls: [], replies: [] })
)

vi.mock('@/runtime/rpc/calls/runtime-rpc-call', () => ({
  callRuntimeRpc: vi.fn(
    (target: unknown, method: string, params: unknown) =>
      new Promise<LayoutApplyReply>((resolve) => {
        rpc.calls.push({ target, method, params })
        rpc.replies.push(resolve)
      })
  )
}))

const ENV = 'env-wsl'
const REPO = 'repo-1'
const WT = `${REPO}::/home/user/proj`
const FILE_PATH = '/home/user/proj/a.ts'
const FILE_ID = `editor:${encodeURIComponent(WT)}:${encodeURIComponent(ENV)}:${encodeURIComponent(FILE_PATH)}`
const GROUP_ID = 'group-1'

let stopRoute: (() => void) | null = null

function mountRoute(serverTabId: (id: string) => string | null = (id) => id) {
  stopRoute?.()
  stopRoute = provideServerLayoutApplyRoutes(ENV, (worktreeId) =>
    worktreeId === WT
      ? { environmentId: ENV, serverTabId, desktopTabId: (id) => id, redraw: () => {} }
      : null
  )
}

function setupStore(tabId: string, paired = true) {
  const hostId = paired ? toRuntimeExecutionHostId(ENV) : 'local'
  const fileId = paired ? FILE_ID : FILE_PATH
  const store = createTestStore()
  store.setState({
    activeWorktreeId: WT,
    repos: [
      {
        id: REPO,
        path: '/home/user/proj',
        displayName: 'proj',
        badgeColor: '#000',
        addedAt: 0,
        ...(paired ? { runtimeOwnerEnvironmentId: ENV } : {}),
        executionHostId: hostId
      }
    ],
    worktreesByRepo: {
      [REPO]: [
        makeWorktree({
          id: WT,
          repoId: REPO,
          path: '/home/user/proj',
          ...(paired ? { runtimeOwnerEnvironmentId: ENV } : {}),
          hostId
        })
      ]
    },
    openFiles: [
      {
        id: fileId,
        filePath: FILE_PATH,
        relativePath: 'a.ts',
        worktreeId: WT,
        language: 'typescript',
        isDirty: false,
        isPreview: true,
        mode: 'edit',
        ...(paired ? { runtimeEnvironmentId: ENV } : {})
      }
    ],
    unifiedTabsByWorktree: {
      [WT]: [
        {
          id: tabId,
          entityId: fileId,
          groupId: GROUP_ID,
          worktreeId: WT,
          contentType: 'editor',
          label: 'a.ts',
          customLabel: null,
          color: null,
          sortOrder: 0,
          createdAt: 1,
          isPreview: true
        }
      ]
    },
    groupsByWorktree: {
      [WT]: [{ id: GROUP_ID, worktreeId: WT, activeTabId: tabId, tabOrder: [tabId] }]
    },
    activeGroupIdByWorktree: { [WT]: GROUP_ID }
  })
  return { store, fileId }
}

afterEach(() => {
  stopRoute?.()
  stopRoute = null
  rpc.calls.length = 0
  rpc.replies.length = 0
  _resetLayoutFramePositionForTests()
})

describe('preview-tab promotion on paired-server workspaces', () => {
  it('routes promotePreviewTab for makePreviewFilePermanent, markFileDirty, and activateTab', () => {
    mountRoute((id) => (id === 'tab-perm-desktop' ? 'tab-perm-server' : id))
    const perm = setupStore('tab-perm-desktop')
    expect(endsPreviewHere(perm.store.getState(), WT)).toBe(false)
    perm.store.getState().makePreviewFilePermanent(perm.fileId, 'tab-perm-desktop')
    expect(perm.store.getState().unifiedTabsByWorktree[WT]?.[0]?.isPreview).toBe(true)

    const dirty = setupStore('tab-edit')
    dirty.store.getState().markFileDirty(dirty.fileId, true)

    const activated = setupStore('tab-act')
    activated.store.getState().activateTab('tab-act', { worktreeId: WT, preservePreview: false })

    expect(rpc.calls).toEqual([
      {
        target: { kind: 'environment', environmentId: ENV },
        method: 'layout.apply',
        params: { command: { type: 'promotePreviewTab', tabId: 'tab-perm-server', workspace: WT } }
      },
      {
        target: { kind: 'environment', environmentId: ENV },
        method: 'layout.apply',
        params: { command: { type: 'promotePreviewTab', tabId: 'tab-edit', workspace: WT } }
      },
      {
        target: { kind: 'environment', environmentId: ENV },
        method: 'layout.apply',
        params: { command: { type: 'promotePreviewTab', tabId: 'tab-act', workspace: WT } }
      }
    ])
  })

  it('routes promotePreviewTab after pinTab succeeds on a frame-drawn paired server', async () => {
    mountRoute()
    const { store } = setupStore('tab-pin')
    store.getState().pinTab('tab-pin', { recordInteraction: false })
    rpc.replies[0]!({ ok: true, frameSeq: 1, result: {} })
    noteLayoutFramePosition(1, ENV)
    for (let i = 0; i < 6; i += 1) {
      await Promise.resolve()
    }
    expect(rpc.calls.map((c) => c.params)).toEqual([
      { command: { type: 'setTabProps', tabId: 'tab-pin', isPinned: true, workspace: WT } },
      { command: { type: 'promotePreviewTab', tabId: 'tab-pin', workspace: WT } }
    ])
  })

  it('falls back locally and clears the in-flight guard when serverTabId is null', () => {
    mountRoute(() => null)
    const { store, fileId } = setupStore('tab-local-only')
    store.getState().makePreviewFilePermanent(fileId, 'tab-local-only')
    expect(rpc.calls).toEqual([])
    expect(store.getState().unifiedTabsByWorktree[WT]?.[0]?.isPreview).toBeUndefined()

    store.setState({
      openFiles: store.getState().openFiles.map((f) => ({ ...f, isPreview: true })),
      unifiedTabsByWorktree: {
        [WT]: store.getState().unifiedTabsByWorktree[WT]!.map((t) => ({ ...t, isPreview: true }))
      }
    })
    mountRoute()
    store.getState().makePreviewFilePermanent(fileId, 'tab-local-only')
    expect(rpc.calls).toHaveLength(1)
  })

  it('preserves local ending for unrouted paired workspaces and local routing for local ones', () => {
    const mirror = setupStore('tab-mirror', true)
    expect(endsPreviewHere(mirror.store.getState(), WT)).toBe(true)
    mirror.store.getState().makePreviewFilePermanent(mirror.fileId, 'tab-mirror')
    expect(rpc.calls).toEqual([])
    expect(mirror.store.getState().unifiedTabsByWorktree[WT]?.[0]?.isPreview).toBeUndefined()

    const local = setupStore('tab-local', false)
    expect(endsPreviewHere(local.store.getState(), WT)).toBe(false)
    local.store.getState().makePreviewFilePermanent(local.fileId, 'tab-local')
    expect(rpc.calls).toEqual([
      {
        target: { kind: 'local' },
        method: 'layout.apply',
        params: { command: { type: 'promotePreviewTab', tabId: 'tab-local', workspace: WT } }
      }
    ])
  })
})
