import { MAX_SYSTEM_PROMPT_CHARS } from '@/lib/chat-limits'
import { ADVANCED_ATTRIBUTES, buildSystemPromptFromSettings, getDefaultAdvancedSettings } from '@/lib/prompt-settings'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APICallError, DefaultChatTransport, readUIMessageStream, type UIMessage } from 'ai'
import { MockLanguageModelV3 } from 'ai/test'
import type { LanguageModelV3StreamPart } from '@ai-sdk/provider'
import { claimFreePrompt } from '@/lib/free-quota'
import { getModel } from '@/lib/providers'
import { checkIpLimit } from '@/lib/ratelimit'
import { POST } from './route'

vi.mock('@/lib/ratelimit', () => ({ checkIpLimit: vi.fn() }))
vi.mock('@/lib/providers', () => ({ getModel: vi.fn() }))

function request(overrides: Record<string, unknown> = {}, cookie?: string) {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify({
      messages: [{ role: 'user', parts: [{ type: 'text', text: 'Hello' }] }],
      systemPrompt: 'You are helpful.',
      mode: 'free',
      ...overrides,
    }),
  })
}

function streamModel(parts: LanguageModelV3StreamPart[]) {
  return new MockLanguageModelV3({
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          for (const part of parts) controller.enqueue(part)
          controller.close()
        },
      }),
    }),
  })
}

async function consumeAsClient(response: Response) {
  const errors: unknown[] = []
  const messages: UIMessage[] = []
  const transport = new DefaultChatTransport({ fetch: async () => response })
  const stream = await transport.sendMessages({
    trigger: 'submit-message', chatId: 'test-chat', messageId: undefined, messages: [], abortSignal: undefined,
  })
  for await (const message of readUIMessageStream({ stream, onError: (error) => errors.push(error) })) {
    messages.push(message)
  }
  return { errors, text: messages.at(-1)?.parts.filter(p => p.type === 'text').map(p => p.text).join('') ?? '' }
}

describe('chat route', () => {
  let model: MockLanguageModelV3
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('FREE_QUOTA_COOKIE_SECRET', 'test-secret')
    vi.stubEnv('NEXTAUTH_SECRET', '')
    vi.mocked(checkIpLimit).mockResolvedValue({ ok: true })
    model = streamModel([
      { type: 'stream-start', warnings: [] },
      { type: 'text-start', id: 'text-1' },
      { type: 'text-delta', id: 'text-1', delta: 'Hello!' },
      { type: 'text-end', id: 'text-1' },
    ])
    vi.mocked(getModel).mockReturnValue(model)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetAllMocks()
    vi.unstubAllEnvs()
  })

  it('accepts the full framework configuration and rejects an oversized prompt', async () => {
    const settings = getDefaultAdvancedSettings()
    for (const attr of ADVANCED_ATTRIBUTES) {
      settings[attr.id].enabled = true
      settings[attr.id].level = 4
    }
    settings.name.details.name = 'Alex'
    settings['gender-presentation'].details.gender = 'nonbinary'
    const response = await POST(request({
      mode: 'byok', byok: { provider: 'google', apiKey: 'test-key' },
      systemPrompt: buildSystemPromptFromSettings(settings),
    }))
    expect(response.status).toBe(200)
    expect((await consumeAsClient(response)).text).toBe('Hello!')
    const rejected = await POST(request({ systemPrompt: 'x'.repeat(MAX_SYSTEM_PROMPT_CHARS + 1) }))
    expect(rejected.status).toBe(400)
  })

  it('rejects requests without a final user message', async () => {
    const response = await POST(request({ messages: [{ role: 'assistant', content: 'Hello' }] }))
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: 'A user message is required' })
  })

  it('reports a missing production signing secret before calling Redis or the model', async () => {
    vi.stubEnv('FREE_QUOTA_COOKIE_SECRET', '')
    const response = await POST(request())
    expect(response.status).toBe(503)
    expect((await response.json()).error).toContain('Free mode is not configured')
    expect(response.headers.has('set-cookie')).toBe(false)
    expect(checkIpLimit).not.toHaveBeenCalled()
    expect(getModel).not.toHaveBeenCalled()
  })

  it('returns a safe error when Redis fails without charging browser quota', async () => {
    vi.mocked(checkIpLimit).mockRejectedValue(new Error('private connection details'))
    const response = await POST(request())
    expect(response.status).toBe(503)
    expect((await response.json()).error).toContain('temporarily unavailable')
    expect(response.headers.has('set-cookie')).toBe(false)
    expect(getModel).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith('[api/chat] IP rate-limit service unavailable')
  })

  it('preserves the IP limit response', async () => {
    vi.mocked(checkIpLimit).mockResolvedValue({ ok: false, reason: 'ip' })
    const response = await POST(request())
    expect(response.status).toBe(429)
    expect((await response.json()).reason).toBe('ip')
    expect(getModel).not.toHaveBeenCalled()
  })

  it('preserves the signed-cookie limit without calling the provider', async () => {
    let cookie: string | null = null
    for (let i = 0; i < 5; i++) cookie = claimFreePrompt(cookie).setCookie
    const response = await POST(request({}, cookie!))
    expect(response.status).toBe(429)
    expect(await response.json()).toMatchObject({ reason: 'session', used: 5 })
    expect(getModel).not.toHaveBeenCalled()
  })

  it('streams a free response and issues the incremented signed cookie', async () => {
    const response = await POST(request())
    expect(response.status).toBe(200)
    expect(await consumeAsClient(response)).toEqual({ text: 'Hello!', errors: [] })
    expect(response.headers.get('x-free-prompts-used')).toBe('1')
    expect(response.headers.get('set-cookie')).toContain('HttpOnly')
    expect(model.doStreamCalls[0].prompt).toEqual([
      { role: 'system', content: 'You are helpful.' },
      { role: 'user', content: [{ type: 'text', text: 'Hello' }] },
    ])
  })

  it('keeps BYOK working when free mode is unconfigured or Redis is unavailable', async () => {
    vi.stubEnv('FREE_QUOTA_COOKIE_SECRET', '')
    vi.mocked(checkIpLimit).mockRejectedValue(new Error('Redis unavailable'))
    const response = await POST(request({
      mode: 'byok', byok: { provider: 'google', apiKey: 'user-key' },
    }))
    expect(response.status).toBe(200)
    expect(await consumeAsClient(response)).toEqual({ text: 'Hello!', errors: [] })
    expect(response.headers.has('set-cookie')).toBe(false)
    expect(checkIpLimit).not.toHaveBeenCalled()
    expect(getModel).toHaveBeenCalledWith({ mode: 'byok', provider: 'google', apiKey: 'user-key' })
  })


  it.each(['openai', 'anthropic', 'google'] as const)('routes %s BYOK with only the supplied credentials', async (provider) => {
    const response = await POST(request({ mode: 'byok', byok: { provider, apiKey: 'user-key' } }))
    expect(await consumeAsClient(response)).toEqual({ text: 'Hello!', errors: [] })
    expect(getModel).toHaveBeenCalledWith({ mode: 'byok', provider, apiKey: 'user-key' })
    expect(checkIpLimit).not.toHaveBeenCalled()
  })

  it('rejects an empty BYOK key before calling any provider', async () => {
    const response = await POST(request({ mode: 'byok', byok: { provider: 'openai', apiKey: '  ' } }))
    expect(response.status).toBe(400)
    expect(getModel).not.toHaveBeenCalled()
  })

  it.each([false, true])('reports provider failures as client errors, including mid-stream=%s', async (partial) => {
    const secretError = new APICallError({
      message: 'Rejected secret-user-key', url: 'https://provider.example',
      requestBodyValues: { secret: 'secret-user-key' }, statusCode: 401,
    })
    const parts: LanguageModelV3StreamPart[] = partial ? [
      { type: 'text-start', id: 'partial' },
      { type: 'text-delta', id: 'partial', delta: 'Partial reply' },
    ] : []
    vi.mocked(getModel).mockReturnValue(streamModel([...parts, { type: 'error', error: secretError }]))
    const response = await POST(request({ mode: 'byok', byok: { provider: 'openai', apiKey: 'secret-user-key' } }))
    const result = await consumeAsClient(response)
    expect(result.errors).toHaveLength(1)
    expect((result.errors[0] as Error).message).toContain('Check your API key')
    expect(result.text).toBe(partial ? 'Partial reply' : '')
    expect(JSON.stringify(result)).not.toContain('secret-user-key')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-user-key')
  })
})
