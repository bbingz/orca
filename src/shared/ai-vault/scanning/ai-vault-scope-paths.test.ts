import { describe, expect, it } from 'vitest'

import { composeWorktreeId } from '../../worktree/id'
import {
  deriveAiVaultScopeSessionPaths,
  deriveAiVaultWorkspaceScopePaths
} from './ai-vault-scope-paths'

const repoId = 'repo-1'

function workspace(path: string, taskFolderRoot?: string, priorPath?: string) {
  return {
    id: composeWorktreeId(repoId, path),
    path,
    repoId,
    priorWorktreeIds: priorPath ? [composeWorktreeId(repoId, priorPath)] : [],
    ...(taskFolderRoot !== undefined ? { taskFolderRoot } : {})
  }
}

describe('deriveAiVaultWorkspaceScopePaths task folder root', () => {
  it('includes the task folder root next to the checkout and a prior checkout', () => {
    expect(
      deriveAiVaultWorkspaceScopePaths(workspace('/work/task/repo', '/work/task', '/work/old'), [])
    ).toEqual(['/work/task/repo', '/work/task', '/work/old'])
  })

  it('leaves a workspace without a task folder root unchanged', () => {
    expect(deriveAiVaultWorkspaceScopePaths(workspace('/work/repo'), [])).toEqual(['/work/repo'])
  })

  it('keeps a single path when the task folder root is the checkout', () => {
    expect(deriveAiVaultWorkspaceScopePaths(workspace('/work/repo', '/work/repo'), [])).toEqual([
      '/work/repo'
    ])
  })

  it('drops a relative task folder root', () => {
    expect(deriveAiVaultWorkspaceScopePaths(workspace('/work/repo', 'task'), [])).toEqual([
      '/work/repo'
    ])
  })

  it('includes a Windows drive task folder root', () => {
    expect(
      deriveAiVaultWorkspaceScopePaths(
        workspace('C:\\work\\task\\repo', 'C:\\work\\task'),
        []
      )
    ).toEqual(['C:\\work\\task\\repo', 'C:\\work\\task'])
  })

  it('includes a UNC task folder root', () => {
    expect(
      deriveAiVaultWorkspaceScopePaths(
        workspace('\\\\server\\share\\task\\repo', '\\\\server\\share\\task'),
        []
      )
    ).toEqual(['\\\\server\\share\\task\\repo', '\\\\server\\share\\task'])
  })

  it('uses the same task folder root for workspace session discovery', () => {
    expect(
      deriveAiVaultScopeSessionPaths(workspace('/work/task/repo', '/work/task'), [], {
        scope: 'workspace'
      })
    ).toEqual(['/work/task/repo', '/work/task'])
  })
})
