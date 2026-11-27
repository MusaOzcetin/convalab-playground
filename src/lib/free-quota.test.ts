import { afterEach, describe, expect, it, vi } from 'vitest'

describe('free quota', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('increments usage and signs the cookie', async () => {
    vi.stubEnv('FREE_QUOTA_COOKIE_SECRET', 'test-secret')
    vi.stubEnv('NODE_ENV', 'production')

    const { claimFreePrompt, getFreeQuotaStatus } = await import('./free-quota')

    const first = claimFreePrompt(null)
    expect(first.ok).toBe(true)
    if (!first.ok) throw new Error('Expected the first free prompt to be accepted')
    expect(first.state.used).toBe(1)
    expect(first.usedAfterIncrement).toBe(1)
    expect(first.setCookie).toContain('HttpOnly')
    expect(first.setCookie).toContain('Secure')

    const status = getFreeQuotaStatus(first.setCookie)
    expect(status.used).toBe(1)
    expect(status.limit).toBe(5)
    expect(status.setCookie).toContain('HttpOnly')

    const second = claimFreePrompt(first.setCookie)
    expect(second.ok).toBe(true)
    expect(second.state.used).toBe(2)
  })

  it('blocks after five prompts', async () => {
    vi.stubEnv('FREE_QUOTA_COOKIE_SECRET', 'test-secret')

    const { claimFreePrompt } = await import('./free-quota')

    let cookie: string | null = null
    for (let i = 0; i < 5; i += 1) {
      const result = claimFreePrompt(cookie)
      expect(result.ok).toBe(true)
      cookie = result.setCookie
    }

    const blocked = claimFreePrompt(cookie)
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) return

    expect(blocked.state.used).toBe(5)
  })
})
