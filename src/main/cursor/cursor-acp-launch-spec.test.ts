import { expect, it } from 'vitest'
import { CURSOR_LAUNCH_SPEC } from './cursor-acp-launch-spec'

it('passes --trust so Cursor Chat ACP skips the first-run workspace trust prompt', () => {
  const args = CURSOR_LAUNCH_SPEC.args({ fullAccess: false, pluginDirs: [] })
  expect(args).toEqual(['--trust', '--disable-auto-update', 'acp'])
  expect(args.indexOf('--trust')).toBeLessThan(args.indexOf('acp'))
})
