import { APICallError, RetryError } from 'ai'

// Never pass provider error messages/bodies to the browser: they may echo keys.
export function getChatErrorMessage(error: unknown, mode: 'free' | 'byok'): string {
  const cause = RetryError.isInstance(error) ? error.lastError : error
  if (mode === 'byok' && APICallError.isInstance(cause)) {
    if ([400, 401, 403].includes(cause.statusCode ?? 0)) {
      return 'The provider rejected this request. Check your API key and its access to the selected model.'
    }
    if (cause.statusCode === 429) {
      return 'Your provider quota or rate limit was reached. Check your API account usage and billing, or try again later.'
    }
    if (cause.statusCode === 404) {
      return 'The selected model is unavailable for this API key. Check model access or choose another provider.'
    }
  }
  return mode === 'byok'
    ? 'The provider request failed. Check your API key and provider, then try again.'
    : 'Request failed. Please try again.'
}
