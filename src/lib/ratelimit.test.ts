import { afterEach, describe, expect, it, vi } from 'vitest'

describe('ip rate limit fallback', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('blocks the 21st request for the same ip when Upstash is not configured', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')

    const { checkIpLimit } = await import('./ratelimit')

    for (let i = 0; i < 20; i += 1) {
      await expect(checkIpLimit('203.0.113.10')).resolves.toEqual({ ok: true })
    }

    await expect(checkIpLimit('203.0.113.10')).resolves.toEqual({ ok: false, reason: 'ip' })
  })
})
