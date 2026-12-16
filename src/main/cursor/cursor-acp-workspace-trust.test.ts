import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { CURSOR_LAUNCH_SPEC } from './cursor-acp-launch-spec'
import { withCursorAcpWorkspaceTrust } from './cursor-acp-workspace-trust'
import { cursorWorkspaceSlug } from '../../shared/agent-launch/cursor-workspace-slug'
import type { AcpStructuredLaunch } from '../acp/launch/acp-structured-launch-resolution'
import type {
  StructuredAgentLaunchPart,
  StructuredAgentLaunchPartResolver
} from '../runtime/agent-session/launch/structured-agent-launch-composition'

const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function partReturning(args: string[]): {
  part: StructuredAgentLaunchPartResolver<AcpStructuredLaunch>
  cwd: string
  home: string
} {
  const cwd = realpathSync.native(mkdtempSync(join(tmpdir(), 'orca-cursor-acp-trust-')))
  const home = realpathSync.native(mkdtempSync(join(tmpdir(), 'orca-cursor-home-')))
  tempDirs.push(cwd, home)
  const partResult: StructuredAgentLaunchPart<AcpStructuredLaunch> = {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: stub only fields the trust wrapper reads
    launch: {
      spec: CURSOR_LAUNCH_SPEC,
      sessionId: 's',
      dataDirectory: cwd,
      command: 'cursor-agent',
      prefixArgs: [],
      args,
      fullAccess: false,
      resume: null
    } as unknown as AcpStructuredLaunch,
    env: { HOME: home, USERPROFILE: home },
    inheritedEnvToDelete: []
  }
  return {
    cwd,
    home,
    part: async () => partResult
  }
}

function trustBasis(
  cwd: string,
  opts: { toolFree: boolean; readOnly: null }
): Parameters<StructuredAgentLaunchPartResolver<AcpStructuredLaunch>>[0] {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: stub only basis fields the wrapper reads
  return {
    record: { location: { workspaceId: 'w', workspaceKind: 'repo', wslDistro: null } },
    launchDirectory: async () => cwd,
    toolFree: opts.toolFree,
    readOnly: opts.readOnly
  } as unknown as Parameters<StructuredAgentLaunchPartResolver<AcpStructuredLaunch>>[0]
}

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: wrapper ignores identity beyond the call signature
const trustIdentity = { sessionId: 's' } as unknown as Parameters<
  StructuredAgentLaunchPartResolver<AcpStructuredLaunch>
>[1]

it('keeps --trust and writes .workspace-trusted when pre-trust is allowed', async () => {
  const { part, cwd, home } = partReturning(['--disable-auto-update', 'acp'])
  const wrapped = withCursorAcpWorkspaceTrust(part, {
    workspaceTrustSettings: () => ({ agentWorkspaceTrustEnabled: true }),
    workspaceTrustRepoDecision: () => 'pre-trust'
  })
  const resolved = await wrapped(
    trustBasis(cwd, { toolFree: false, readOnly: null }),
    trustIdentity
  )
  expect(resolved.launch.args).toEqual(['--trust', '--disable-auto-update', 'acp'])
  const slug = cursorWorkspaceSlug(cwd)
  expect(slug).toBeTruthy()
  const trustFile = join(home, '.cursor', 'projects', slug!, '.workspace-trusted')
  expect(JSON.parse(readFileSync(trustFile, 'utf-8'))).toMatchObject({ workspacePath: cwd })
})

it('strips --trust when the repo chose agent-asks', async () => {
  const { part, cwd } = partReturning(['--trust', '--disable-auto-update', 'acp'])
  const wrapped = withCursorAcpWorkspaceTrust(part, {
    workspaceTrustSettings: () => ({ agentWorkspaceTrustEnabled: true }),
    workspaceTrustRepoDecision: () => 'agent-asks'
  })
  const resolved = await wrapped(
    trustBasis(cwd, { toolFree: false, readOnly: null }),
    trustIdentity
  )
  expect(resolved.launch.args).toEqual(['--disable-auto-update', 'acp'])
})

it('still passes --trust for tool-free runs but does not persist workspace trust', async () => {
  const { part, cwd, home } = partReturning(['--disable-auto-update', 'acp'])
  const wrapped = withCursorAcpWorkspaceTrust(part, {
    workspaceTrustSettings: () => ({ agentWorkspaceTrustEnabled: true }),
    workspaceTrustRepoDecision: () => 'pre-trust'
  })
  const resolved = await wrapped(trustBasis(cwd, { toolFree: true, readOnly: null }), trustIdentity)
  expect(resolved.launch.args).toEqual(['--trust', '--disable-auto-update', 'acp'])
  const slug = cursorWorkspaceSlug(cwd)
  expect(() =>
    readFileSync(join(home, '.cursor', 'projects', slug!, '.workspace-trusted'), 'utf-8')
  ).toThrow()
})
