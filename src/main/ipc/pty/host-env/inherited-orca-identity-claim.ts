// Host entries call this before spawning children. Do not invoke at import time:
// Rolldown may evaluate this module while loading a shared daemon chunk into the CLI
// (#71704), which would clear the caller's ORCA_PANE_KEY before `claude-teams` reads it.
// Built Electron host entries still drop from their banner (inherited-orca-identity-banner.ts).
import { dropInheritedOrcaIdentityEnv } from './inherited-orca-identity-env'

/** Drop inherited Orca identity from `process.env` for this host process. */
export function claimInheritedOrcaIdentityDrop(): void {
  dropInheritedOrcaIdentityEnv()
}
