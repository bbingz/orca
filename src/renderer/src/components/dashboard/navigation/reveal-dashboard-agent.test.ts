// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { useAppStore } from '@/store/index'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { makeStructuredChatTab } from '@/store/slices/tabs/tab-group.test-fixture'
import { revealTerminalPane } from '@/lib/workspace/activation/reveal-terminal-pane'
import { revealDashboardAgent } from './reveal-dashboard-agent'

const REPO_ID = 'repo-1'
const WORKTREE_ID = 'repo-1::/tmp/wt-feature'
const TAB_ID = 'tab-1'
const LEAF_ID = 'leaf-1'

const initialState = useAppStore.getState()

function seedAgentsSidebarWithCliWorktree(): void {
  useAppStore.setState({
    sidebarBody: 'agents',
    activeView: 'terminal',
    pendingRevealWorktree: null,
    hideCliCreatedWorkspaces: true,
    worktreesByRepo: {
      [REPO_ID]: [
        makeWorktree({
          id: WORKTREE_ID,
          repoId: REPO_ID,
          cliProvenance: { kind: 'created-by-cli', createdAt: 1 }
        })
      ]
    }
  })
}

afterEach(() => {
  useAppStore.setState(initialState, true)
})

describe('revealDashboardAgent', () => {
  it('switches from Agents/Activity to Projects, lifts hiding filters, and queues reveal for a terminal card', () => {
    seedAgentsSidebarWithCliWorktree()

    const revealed = revealDashboardAgent({
      repoId: REPO_ID,
      worktreeId: WORKTREE_ID,
      tabId: TAB_ID,
      leafId: LEAF_ID
    })

    expect(revealed).toBe(true)
    const state = useAppStore.getState()
    expect(state.activeWorktreeId).toBe(WORKTREE_ID)
    expect(state.sidebarBody).toBe('workspaces')
    expect(state.hideCliCreatedWorkspaces).toBe(false)
    expect(state.pendingRevealWorktree?.worktreeId).toBe(WORKTREE_ID)
  })

  it('switches from Agents/Activity to Projects, lifts hiding filters, and queues reveal for an agent-session card', () => {
    seedAgentsSidebarWithCliWorktree()
    useAppStore.setState({
      unifiedTabsByWorktree: {
        [WORKTREE_ID]: [
          makeStructuredChatTab({
            id: TAB_ID,
            worktreeId: WORKTREE_ID,
            entityId: 'session-1',
            executionHostId: 'local'
          })
        ]
      }
    })

    revealDashboardAgent({
      repoId: REPO_ID,
      worktreeId: WORKTREE_ID,
      tabId: TAB_ID,
      leafId: LEAF_ID,
      executionHostId: 'local'
    })

    const state = useAppStore.getState()
    expect(state.activeWorktreeId).toBe(WORKTREE_ID)
    expect(state.sidebarBody).toBe('workspaces')
    expect(state.hideCliCreatedWorkspaces).toBe(false)
    expect(state.pendingRevealWorktree?.worktreeId).toBe(WORKTREE_ID)
  })

  it('leaves Agents/Activity sidebar untouched when revealTerminalPane is called without showWorkspaceList', () => {
    seedAgentsSidebarWithCliWorktree()

    const revealed = revealTerminalPane({
      worktreeId: WORKTREE_ID,
      tabId: TAB_ID,
      leafId: LEAF_ID,
      executionHostId: null
    })

    expect(revealed).toBe(true)
    const state = useAppStore.getState()
    expect(state.sidebarBody).toBe('agents')
    expect(state.hideCliCreatedWorkspaces).toBe(true)
    expect(state.pendingRevealWorktree).toBeNull()
  })

  it('leaves Agents/Activity sidebar untouched when the target worktree is missing', () => {
    seedAgentsSidebarWithCliWorktree()

    const revealed = revealDashboardAgent({
      repoId: REPO_ID,
      worktreeId: 'repo-1::/tmp/missing',
      tabId: TAB_ID,
      leafId: LEAF_ID
    })

    expect(revealed).toBe(false)
    const state = useAppStore.getState()
    expect(state.sidebarBody).toBe('agents')
    expect(state.hideCliCreatedWorkspaces).toBe(true)
    expect(state.pendingRevealWorktree).toBeNull()
  })
})
