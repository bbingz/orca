import { afterEach, describe, expect, it, vi } from 'vitest'

describe('inherited-orca-identity-claim', () => {
  afterEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
  })

  it('does not clear ORCA_PANE_KEY when the claim module is only imported', async () => {
    vi.stubEnv('ORCA_PANE_KEY', 'tab-1:leaf-1')
    vi.stubEnv('ORCA_TERMINAL_HANDLE', 'term_cli')
    await import('./inherited-orca-identity-claim')
    expect(process.env.ORCA_PANE_KEY).toBe('tab-1:leaf-1')
    expect(process.env.ORCA_TERMINAL_HANDLE).toBe('term_cli')
  })

  it('clears inherited identity only when claimInheritedOrcaIdentityDrop runs', async () => {
    vi.stubEnv('ORCA_PANE_KEY', 'tab-1:leaf-1')
    vi.stubEnv('ORCA_TERMINAL_HANDLE', 'term_host')
    vi.stubEnv('ORCA_AGENT_TEAMS_TEAM_ID', 'team-1')
    vi.stubEnv('ORCA_AGENT_TEAMS_SHIM_BIN', '/tmp/shim')
    const { claimInheritedOrcaIdentityDrop } = await import('./inherited-orca-identity-claim')
    expect(process.env.ORCA_PANE_KEY).toBe('tab-1:leaf-1')
    claimInheritedOrcaIdentityDrop()
    expect(process.env.ORCA_PANE_KEY).toBeUndefined()
    expect(process.env.ORCA_TERMINAL_HANDLE).toBeUndefined()
    expect(process.env.ORCA_AGENT_TEAMS_TEAM_ID).toBeUndefined()
    expect(process.env.ORCA_AGENT_TEAMS_SHIM_BIN).toBeUndefined()
  })
})
