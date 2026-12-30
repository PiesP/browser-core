import { waitAbortError } from './wait-abort-error.js';

/**
 * Returns a promise that resolves after `ms` milliseconds.
 *
 * On pre-abort or mid-flight abort, preserves a DOMException signal reason;
 * other reasons become a new AbortError without the original cause.
 *
 * @param ms - Delay duration in milliseconds
 * @param signal - Optional AbortSignal for cancellation
 * @returns Promise that resolves after the delay or rejects on abort
 */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(waitAbortError(signal));
  if (ms <= 0) return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      signal?.removeEventListener('abort', handleAbort);
      resolve();
    }, ms);

    const handleAbort = (): void => {
      clearTimeout(timeoutId);
      reject(waitAbortError(signal));
    };

    signal?.addEventListener('abort', handleAbort, { once: true });
  });
}
