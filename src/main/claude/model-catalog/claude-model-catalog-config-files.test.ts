import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { createClaudeModelCatalogProbe } from './claude-model-catalog-probe'

it('re-stamps the Claude catalog when cache/gateway-models.json changes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-claude-gateway-catalog-'))
  try {
    const configDir = join(root, 'config')
    const executable = join(root, 'bin', process.platform === 'win32' ? 'claude.cmd' : 'claude')
    await mkdir(configDir, { recursive: true })
    await mkdir(join(root, 'bin'), { recursive: true })
    await writeFile(
      executable,
      process.platform === 'win32' ? '@echo claude\r\n' : '#!/bin/sh\necho claude\n',
      { mode: 0o755 }
    )
    const probe = createClaudeModelCatalogProbe({
      resolveCommand: () => ({ command: executable, prefixArgs: [] }),
      resolveAuthPolicy: () => ({ account: 'system' }),
      resolveInheritedEnv: async () => ({ PATH: root, HOME: root }),
      resolveEnv: async () => ({})
    })
    const accountHome = { variable: 'CLAUDE_CONFIG_DIR', path: configDir }
    const stamp = async () => (await probe.resolve?.(accountHome, root, 'snapshot'))?.inputStamp

    const initial = await stamp()
    expect(initial).toBeTruthy()
    expect(await stamp()).toBe(initial)

    const settings = join(configDir, 'settings.json')
    await writeFile(settings, '{"model":"old"}\n')
    const afterSettings = await stamp()
    expect(afterSettings).not.toBe(initial)

    const gateway = join(configDir, 'cache', 'gateway-models.json')
    await mkdir(join(configDir, 'cache'))
    await writeFile(gateway, '{"models":["a"]}\n')
    const afterGateway = await stamp()
    expect(afterGateway, gateway).not.toBe(afterSettings)
    await writeFile(gateway, '{"models":["a"]}\n')
    expect(await stamp(), gateway).toBe(afterGateway)
    await writeFile(gateway, '{"models":["a","b"]}\n')
    expect(await stamp(), gateway).not.toBe(afterGateway)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
