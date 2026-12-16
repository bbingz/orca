import { expect, it } from 'vitest'
import { CURSOR_LAUNCH_SPEC } from './cursor-acp-launch-spec'

it('omits --trust by default so bare args() callers (model probes) do not pre-trust', () => {
  expect(CURSOR_LAUNCH_SPEC.args({ fullAccess: false, pluginDirs: [] })).toEqual([
    '--disable-auto-update',
    'acp'
  ])
})

it('passes --trust before acp when the chat launch opts into pre-trust', () => {
  const args = CURSOR_LAUNCH_SPEC.args({
    fullAccess: false,
    pluginDirs: [],
    preTrustWorkspace: true
  })
  expect(args).toEqual(['--trust', '--disable-auto-update', 'acp'])
  expect(args.indexOf('--trust')).toBeLessThan(args.indexOf('acp'))
})
