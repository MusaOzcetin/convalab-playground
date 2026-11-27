import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('ip rate limit fallback', () => {
  beforeEach(() => {
    for (const key of ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) {
      vi.stubEnv(key, '')
    }
  })

  afterEach(() => {
    vi.doUnmock('@upstash/ratelimit')
    vi.restoreAllMocks()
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

  it('defers invalid Redis configuration until a free-mode quota check', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'not-a-rest-url')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token')

    // Importing this dependency must not prevent the chat route serving BYOK.
    const { checkIpLimit } = await import('./ratelimit')
    await expect(checkIpLimit('203.0.113.10')).rejects.toThrow()
  })

  it('uses managed Vercel credentials instead of stale legacy credentials', async () => {
    vi.stubEnv('KV_REST_API_URL', 'https://managed.example.com')
    vi.stubEnv('KV_REST_API_TOKEN', 'managed-token')
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'not-a-rest-url')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'old-token')

    const limit = vi.fn().mockResolvedValue({ success: true })
    vi.doMock('@upstash/ratelimit', () => ({
      Ratelimit: class {
        static slidingWindow = vi.fn()
        limit = limit
      },
    }))
    const { checkIpLimit } = await import('./ratelimit')
    await expect(checkIpLimit('203.0.113.10')).resolves.toEqual({ ok: true })
    expect(limit).toHaveBeenCalledWith('203.0.113.10')
  })

  it('rejects incomplete managed credentials instead of mixing in the old token', async () => {
    vi.stubEnv('KV_REST_API_URL', 'https://managed.example.com')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'old-token')

    const { checkIpLimit } = await import('./ratelimit')
    await expect(checkIpLimit('203.0.113.10')).rejects.toThrow('Incomplete managed Redis configuration')
  })
})
