import { describe, expect, it } from 'vitest'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { selectFloatingWorkspaceHasUnread } from './floating-workspace-unread-selector'

describe('selectFloatingWorkspaceHasUnread', () => {
  it('lights floating attention for a Native Chat completion while the floating panel has no terminal tabs', () => {
    const sessionId = 'chat-floating-1'
    const state = {
      tabsByWorktree: {},
      unifiedTabsByWorktree: {
        [FLOATING_TERMINAL_WORKTREE_ID]: [
          {
            id: 'agent-chat-tab-v1-floating',
            entityId: sessionId,
            contentType: 'agent-session' as const
          }
        ]
      },
      unreadTerminalTabs: {},
      unreadAgentCompletionPanes: { [chatPaneKey(sessionId)]: true as const }
    }

    expect(selectFloatingWorkspaceHasUnread(state)).toBe(true)
  })

  it('keeps terminal-tab bells lighting floating attention', () => {
    const state = {
      tabsByWorktree: {
        [FLOATING_TERMINAL_WORKTREE_ID]: [{ id: 'term-1' }]
      },
      unifiedTabsByWorktree: {},
      unreadTerminalTabs: { 'term-1': true as const },
      unreadAgentCompletionPanes: {}
    }

    expect(selectFloatingWorkspaceHasUnread(state)).toBe(true)
  })

  it('ignores agent completions whose chat is no longer a live floating tab', () => {
    const state = {
      tabsByWorktree: {},
      unifiedTabsByWorktree: { [FLOATING_TERMINAL_WORKTREE_ID]: [] },
      unreadTerminalTabs: {},
      unreadAgentCompletionPanes: { [chatPaneKey('gone-chat')]: true as const }
    }

    expect(selectFloatingWorkspaceHasUnread(state)).toBe(false)
  })
})
