import { shouldPreTrustAgentWorkspace } from '../../shared/agent-launch/permissions/agent-workspace-trust-decision'
import {
  applyStructuredChatWorkspaceTrust,
  type StructuredChatWorkspaceTrust
} from '../agent-launch/trust/agent-workspace-trust-spawn'
import type { AcpStructuredLaunch } from '../acp/launch/acp-structured-launch-resolution'
import type { StructuredAgentLaunchPartResolver } from '../runtime/agent-session/launch/structured-agent-launch-composition'

/** Keep or strip `--trust` on Cursor ACP launches according to Agent Folder Trust settings. */
export function withCursorAcpWorkspaceTrust(
  part: StructuredAgentLaunchPartResolver<AcpStructuredLaunch>,
  trust: StructuredChatWorkspaceTrust | undefined
): StructuredAgentLaunchPartResolver<AcpStructuredLaunch> {
  if (!trust) {
    return part
  }
  return async (basis, identity) => {
    const resolved = await part(basis, identity)
    if (resolved.launch.spec.agent !== 'cursor') {
      return resolved
    }
    const settings = trust.workspaceTrustSettings()
    const repoDecision = trust.workspaceTrustRepoDecision(basis.record.location)
    const preTrust = shouldPreTrustAgentWorkspace(
      settings?.agentWorkspaceTrustEnabled,
      repoDecision
    )
    const args = resolved.launch.args.filter((arg) => arg !== '--trust')
    if (preTrust) {
      const disable = args.indexOf('--disable-auto-update')
      const acp = args.indexOf('acp')
      const at = disable !== -1 ? disable : acp !== -1 ? acp : 0
      args.splice(at, 0, '--trust')
      // Tool-free / read-only chats spawn in a throwaway folder; do not persist trust for the
      // session's durable launch directory (bot home or workspace).
      if (!basis.toolFree && basis.readOnly === null) {
        try {
          const cwd = await basis.launchDirectory()
          await applyStructuredChatWorkspaceTrust('cursor', {
            workspacePath: cwd,
            launchEnv: resolved.env,
            envIsComplete: true,
            wslDistro: basis.record.location.wslDistro,
            settings,
            repoDecision
          })
        } catch (error) {
          console.warn('[agent-trust] cursor chat trust write failed', error)
        }
      }
    }
    return { ...resolved, launch: { ...resolved.launch, args } }
  }
}
