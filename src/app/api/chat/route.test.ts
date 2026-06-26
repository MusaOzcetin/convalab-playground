import { describe, expect, it } from 'vitest'

import { POST } from './route'

describe('chat route validation', () => {
  it('rejects requests without a final user message', async () => {
    const request = new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        messages: [{ role: 'assistant', content: 'Hello' }],
        systemPrompt: 'You are helpful.',
        mode: 'free',
      }),
    })

    const response = await POST(request)
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: 'A user message is required' })
  })
})
