import { isDomException } from '../error/abort-signal.js';

/** Wait helpers preserve DOMException reasons and discard other causes. */
export function waitAbortError(signal: AbortSignal | undefined, message?: string): DOMException {
  const reason: unknown = signal?.reason;
  return isDomException(reason)
    ? reason
    : new DOMException(message ?? 'The operation was aborted.', 'AbortError');
}
