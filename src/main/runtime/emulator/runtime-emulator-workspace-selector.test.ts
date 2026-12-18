import { describe, expect, it, vi } from 'vitest'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../shared/workspace/identity/floating-workspace-id'
import type { EmulatorBridge } from '../../emulator/emulator-bridge'
import type { EmulatorSessionInfo } from '../../emulator/emulator-types'
import type { RuntimeStore } from '../construction/runtime-store-contract'
import { OrcaRuntimeService } from '../orca-runtime'

function sessionFor(deviceUdid: string): EmulatorSessionInfo {
  return {
    deviceUdid,
    backend: 'ios',
    streamUrl: `http://127.0.0.1:9000/${deviceUdid}`,
    wsUrl: `ws://127.0.0.1:9001/${deviceUdid}`,
    streamCodec: 'mjpeg'
  }
}

function createRuntime(folderIds: string[] = ['fw-1']) {
  const activeByWorktree = new Map<string, EmulatorSessionInfo>()
  const shutdowns: string[] = []
  const rawBridge = {
    getActiveForWorktree: (worktreeId?: string) =>
      worktreeId ? (activeByWorktree.get(worktreeId) ?? null) : null,
    getReusableActiveForWorktree: async (worktreeId: string, device?: string) => {
      const current = activeByWorktree.get(worktreeId)
      return current && (!device || current.deviceUdid === device) ? current : null
    },
    stopActiveForSwitch: async (worktreeId: string) => {
      const current = activeByWorktree.get(worktreeId)
      activeByWorktree.delete(worktreeId)
      return current?.deviceUdid ?? null
    },
    acquireHelperForDevice: async (device: string) => ({
      info: sessionFor(device),
      release: async () => {}
    }),
    registerActiveEmulator: (worktreeId: string, info: EmulatorSessionInfo) => {
      activeByWorktree.set(worktreeId, info)
    },
    unregisterActiveEmulator: (worktreeId: string) => {
      activeByWorktree.delete(worktreeId)
    },
    listActiveSessions: async (worktreeId?: string) =>
      [...activeByWorktree.entries()]
        .filter(([id]) => !worktreeId || id === worktreeId)
        .map(([id, info]) => ({ worktreeId: id, ...info })),
    shutdownActiveManagedForWorktree: async (worktreeId: string) => {
      shutdowns.push(worktreeId)
      const current = activeByWorktree.get(worktreeId)
      activeByWorktree.delete(worktreeId)
      return current?.deviceUdid ?? null
    }
  }
  const rawStore = {
    getRepos: () => [],
    getRepo: () => undefined,
    getAllWorktreeMeta: () => ({}),
    getFolderWorkspaces: () =>
      folderIds.map((id) => ({
        id,
        projectGroupId: 'group-1',
        name: `Folder ${id}`,
        folderPath: `/tmp/${id}`
      })),
    getSettings: () => ({ mobileEmulatorEnabled: true })
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Minimal test double implementing only RuntimeStore methods read during emulator workspace resolution.
  const runtime = new OrcaRuntimeService(rawStore as unknown as RuntimeStore)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Minimal test double implementing only EmulatorBridge session tracking methods exercised here.
  runtime.setEmulatorBridge(rawBridge as unknown as EmulatorBridge)
  // Prevent unowned fallback window lookups from throwing noise when authoritativeWindowId is unset.
  vi.spyOn(runtime, 'ownerWindowKeyForWorkspaceKey').mockReturnValue('win-1')
  return { runtime, activeByWorktree, shutdowns }
}

describe('OrcaRuntimeService emulator workspace selector resolution', () => {
  it.each([FLOATING_TERMINAL_WORKTREE_ID, `id:${FLOATING_TERMINAL_WORKTREE_ID}`])(
    'attaches, lists, unregisters, and shuts down the floating workspace selector %s without touching a folder workspace session',
    async (selector) => {
      const { runtime, activeByWorktree, shutdowns } = createRuntime(['fw-1'])

      await runtime.emulatorAttach({ worktree: 'folder:fw-1', device: 'SIM-MAIN' })
      const attached = await runtime.emulatorAttach({ worktree: selector, device: 'SIM-FLOAT' })

      expect(attached.attached).toBe(true)
      expect(attached.info?.deviceUdid).toBe('SIM-FLOAT')
      expect(activeByWorktree.get(FLOATING_TERMINAL_WORKTREE_ID)?.deviceUdid).toBe('SIM-FLOAT')
      expect(activeByWorktree.get('folder:fw-1')?.deviceUdid).toBe('SIM-MAIN')

      const listed = await runtime.emulatorList({ worktree: selector })
      expect(listed.sessions.map((row) => [row.worktreeId, row.deviceUdid])).toEqual([
        [FLOATING_TERMINAL_WORKTREE_ID, 'SIM-FLOAT']
      ])

      await runtime.emulatorShutdown({ worktree: selector, managedOnly: true })
      expect(shutdowns).toEqual([FLOATING_TERMINAL_WORKTREE_ID])
      expect(activeByWorktree.has(FLOATING_TERMINAL_WORKTREE_ID)).toBe(false)
      expect(activeByWorktree.get('folder:fw-1')?.deviceUdid).toBe('SIM-MAIN')

      await runtime.emulatorAttach({ worktree: selector, device: 'SIM-FLOAT-2' })
      await runtime.emulatorUnregisterActive({ worktree: selector })
      expect(activeByWorktree.has(FLOATING_TERMINAL_WORKTREE_ID)).toBe(false)
    }
  )

  it('still resolves existing folder workspaces and rejects unknown, missing, and ambiguous folder selectors', async () => {
    const { runtime } = createRuntime(['fw-1'])

    const folderAttach = await runtime.emulatorAttach({
      worktree: 'id:folder:fw-1',
      device: 'SIM-FOLDER'
    })
    expect(folderAttach.attached).toBe(true)

    await expect(
      runtime.emulatorAttach({ worktree: 'no-such-workspace', device: 'SIM-X' })
    ).rejects.toThrow('selector_not_found')
    await expect(
      runtime.emulatorAttach({ worktree: 'folder:missing', device: 'SIM-X' })
    ).rejects.toThrow('selector_not_found')

    const ambiguous = createRuntime(['dup-1', 'dup-1'])
    await expect(
      ambiguous.runtime.emulatorAttach({ worktree: 'folder:dup-1', device: 'SIM-X' })
    ).rejects.toThrow('selector_ambiguous')
  })
})
