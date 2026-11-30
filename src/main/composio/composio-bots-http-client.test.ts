import { afterEach, describe, expect, it, vi } from 'vitest'
import { setMainHttpClient } from '../network/http-client'
import { ComposioBots } from './composio-bots'

const TOOLKITS_URL = 'https://backend.composio.dev/api/v3.1/toolkits?sort_by=usage&limit=1'

describe('ComposioBots HTTP client', () => {
  afterEach(() => {
    setMainHttpClient(null)
    vi.unstubAllGlobals()
  })

  it('reads Composio through the main HTTP client', async () => {
    const seen: string[] = []
    setMainHttpClient({
      fetch: (url) => {
        seen.push(url)
        throw new Error('main client')
      },
      proxySession: () => null
    })
    vi.stubGlobal('fetch', (url: unknown) => {
      seen.push(`global:${String(url)}`)
      throw new Error('global fetch')
    })
    const bots = new ComposioBots({
      keys: { read: () => 'k_test', save() {}, clear() {} },
      cliOf: async () => {
        throw new Error('no cli')
      },
      botIds: () => [],
      onChange() {}
    })

    await expect(bots.checkLimit()).rejects.toThrow(
      'Composio didn’t answer. Check your connection.'
    )
    expect(seen).toEqual([TOOLKITS_URL])
  })
})
