import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import type { PluginThemeBackgroundArtifact } from '../../../shared/plugins/artifacts/plugin-theme-background'
import { parsePluginImageUrl } from '../../../shared/plugins/images/plugin-image-url'
import { bumpPluginDevRevision, pluginDevRevision } from '../development/plugin-dev-revision'
import type { ValidDiscoveredPlugin } from '../discovery/plugin-discovery'
import { resolvePluginThemeBackground } from './plugin-theme-background-image'

function plugin(overrides: {
  isDev: boolean
  contentHash: string | null
  rootDir: string
}): ValidDiscoveredPlugin {
  return {
    pluginKey: 'acme.theme',
    consentFingerprint: 'unused',
    // SAFETY: the resolver reads pluginKey, rootDir, contentHash, and isDev, not the manifest.
    manifest: {} as ValidDiscoveredPlugin['manifest'],
    ...overrides
  }
}

const background: PluginThemeBackgroundArtifact = {
  path: 'images/a.webp',
  videoPath: 'images/a.mp4',
  opacity: 0.5
}

describe('resolvePluginThemeBackground', () => {
  it('keeps an installed theme image pinned to its content hash', () => {
    const hash = 'ab'.repeat(32)
    const resolved = resolvePluginThemeBackground(
      plugin({ isDev: false, contentHash: hash, rootDir: '/unused' }),
      0,
      { path: 'images/a.webp' }
    )
    expect(resolved?.url).toBe(`orca-plugin-image://installed/acme.theme/${hash}/theme-0`)
  })

  it('changes a development theme image url when the dev watcher sees an edit', () => {
    const rootDir = join(tmpdir(), `orca-theme-bg-${process.pid}`)
    const devPlugin = plugin({ isDev: true, contentHash: null, rootDir })
    const revisionBefore = pluginDevRevision(rootDir)
    const first = resolvePluginThemeBackground(devPlugin, 0, background)
    bumpPluginDevRevision(rootDir)
    const revisionAfter = pluginDevRevision(rootDir)
    const second = resolvePluginThemeBackground(devPlugin, 0, background)

    expect(revisionAfter).not.toBe(revisionBefore)
    expect(new URL(first?.url ?? '').searchParams.get('v')).toBe(revisionBefore)
    expect(new URL(second?.url ?? '').searchParams.get('v')).toBe(revisionAfter)
    expect(new URL(first?.videoUrl ?? '').searchParams.get('v')).toBe(revisionBefore)
    expect(new URL(second?.videoUrl ?? '').searchParams.get('v')).toBe(revisionAfter)
    expect(parsePluginImageUrl(second?.url ?? '')).toEqual({
      kind: 'installed',
      pluginKey: 'acme.theme',
      contentHash: 'dev',
      slot: 'theme-0'
    })
    expect(parsePluginImageUrl(second?.videoUrl ?? '')).toEqual({
      kind: 'installed',
      pluginKey: 'acme.theme',
      contentHash: 'dev',
      slot: 'theme-0-video'
    })
  })
})
