import { describe, expect, it } from 'vitest'
import { APICallError, RetryError } from 'ai'
import { getChatErrorMessage } from './chat-errors'

function providerError(statusCode: number) {
  return new APICallError({ message: 'private-token', url: 'https://provider.example', requestBodyValues: {}, statusCode })
}

describe('provider errors', () => {
  it.each([400, 401, 403])('shows key and access guidance for HTTP %s without exposing provider text', (status) => {
    expect(getChatErrorMessage(providerError(status), 'byok')).toContain('Check your API key')
    expect(getChatErrorMessage(providerError(status), 'byok')).not.toContain('private-token')
  })

  it('distinguishes provider quota from the playground free quota, including retry failures', () => {
    const error = new RetryError({ message: 'private-token', reason: 'maxRetriesExceeded', errors: [providerError(429)] })
    expect(getChatErrorMessage(error, 'byok')).toContain('provider quota or rate limit')
    expect(getChatErrorMessage(error, 'byok')).not.toContain('Free limit')
  })

  it('explains model access errors and safely handles unknown failures', () => {
    expect(getChatErrorMessage(providerError(404), 'byok')).toContain('model is unavailable')
    expect(getChatErrorMessage(new Error('private-token'), 'byok')).not.toContain('private-token')
    expect(getChatErrorMessage(providerError(401), 'free')).toBe('Request failed. Please try again.')
  })
})
