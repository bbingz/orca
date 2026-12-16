import { expect, it } from 'vitest'
import { CURSOR_LAUNCH_SPEC } from './cursor-acp-launch-spec'

it('passes --trust by default so Cursor Chat ACP skips the first-run workspace trust prompt', () => {
  const args = CURSOR_LAUNCH_SPEC.args({ fullAccess: false, pluginDirs: [] })
  expect(args).toEqual(['--trust', '--disable-auto-update', 'acp'])
  expect(args.indexOf('--trust')).toBeLessThan(args.indexOf('acp'))
})

it('omits --trust when Agent Folder Trust is off or the repo chose agent-asks', () => {
  expect(
    CURSOR_LAUNCH_SPEC.args({ fullAccess: false, pluginDirs: [], preTrustWorkspace: false })
  ).toEqual(['--disable-auto-update', 'acp'])
})
