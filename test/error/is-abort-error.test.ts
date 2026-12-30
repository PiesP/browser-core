import { describe, expect, it } from 'vite-plus/test';
import { isAbortError, isCancellationError } from '../../src/error/is-abort-error.js';

describe('isAbortError', () => {
  it('detects DOMException with AbortError name', () => {
    expect(isAbortError(new DOMException('aborted', 'AbortError'))).toBe(true);
  });

  it('rejects DOMException with different name', () => {
    expect(isAbortError(new DOMException('timeout', 'TimeoutError'))).toBe(false);
  });

  it('rejects plain Error', () => {
    expect(isAbortError(new Error('cancelled'))).toBe(false);
  });

  it('rejects non-DOMException with AbortError name', () => {
    expect(isAbortError({ name: 'AbortError' })).toBe(false);
  });

  it('rejects null and undefined', () => {
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError(undefined)).toBe(false);
  });

  it('rejects string', () => {
    expect(isAbortError('aborted')).toBe(false);
  });

  describe('with checkTimeout option', () => {
    it('detects TimeoutError DOMException when checkTimeout is true', () => {
      expect(
        isAbortError(new DOMException('timed out', 'TimeoutError'), { checkTimeout: true })
      ).toBe(true);
    });

    it('does not detect TimeoutError when checkTimeout is false', () => {
      expect(
        isAbortError(new DOMException('timed out', 'TimeoutError'), { checkTimeout: false })
      ).toBe(false);
    });

    it('does not detect TimeoutError when checkTimeout is not set (default)', () => {
      expect(isAbortError(new DOMException('timed out', 'TimeoutError'))).toBe(false);
    });

    it('still detects AbortError when checkTimeout is true', () => {
      expect(isAbortError(new DOMException('aborted', 'AbortError'), { checkTimeout: true })).toBe(
        true
      );
    });

    it('rejects plain objects with TimeoutError name', () => {
      expect(isAbortError({ name: 'TimeoutError' }, { checkTimeout: true })).toBe(false);
    });
  });
});

describe('isCancellationError', () => {
  it('does not infer cancellation from the message when the root name is unreadable', () => {
    const error = {
      get name(): never {
        throw new Error('unavailable');
      },
      message: 'cancelled',
    };
    expect(isCancellationError(error, { checkMessage: true })).toBe(false);
  });

  it('reads the root name once before following its cause', () => {
    let reads = 0;
    const error = {
      get name() {
        reads++;
        return 'Error';
      },
      cause: { name: 'AbortError' },
    };
    expect(isCancellationError(error)).toBe(true);
    expect(reads).toBe(1);
  });

  it('detects DOMException with AbortError name', () => {
    expect(isCancellationError(new DOMException('aborted', 'AbortError'))).toBe(true);
  });

  it('detects error with AbortError cause chain', () => {
    const cause = new DOMException('aborted', 'AbortError');
    const error = new Error('something', { cause });
    expect(isCancellationError(error)).toBe(true);
  });

  it('detects AbortError through multiple nested causes', () => {
    const abortError = new DOMException('aborted', 'AbortError');
    const inner = new Error('inner', { cause: abortError });
    const outer = new Error('outer', { cause: inner });
    expect(isCancellationError(outer)).toBe(true);
  });

  it('bounds traversal of generated cause chains', () => {
    const generated = new Proxy({}, { get: () => generated, has: () => true });
    expect(isCancellationError(generated)).toBe(false);
  });

  it('detects message containing "cancelled"', () => {
    const error = new Error('Operation was cancelled by user');
    expect(isCancellationError(error, { checkMessage: true })).toBe(true);
  });

  it('detects message containing "canceled"', () => {
    const error = new Error('Operation was canceled');
    expect(isCancellationError(error, { checkMessage: true })).toBe(true);
  });

  it('rejects an error whose message getter throws', () => {
    const error = {
      get message(): never {
        throw new Error('message is not readable');
      },
    };

    expect(() => isCancellationError(error, { checkMessage: true })).not.toThrow();
    expect(isCancellationError(error, { checkMessage: true })).toBe(false);
  });

  it('rejects abort message without keyword flag', () => {
    const error = new Error('cancelled by user');
    expect(isCancellationError(error)).toBe(false);
  });

  it('rejects null', () => {
    expect(isCancellationError(null)).toBe(false);
  });

  it('detects plain object with name "AbortError"', () => {
    // isCancellationError checks name property on any object, not just DOMException
    // (matches wasm isCancellationError behavior in error-utils.ts:62-68)
    expect(isCancellationError({ name: 'AbortError' })).toBe(true);
  });
});
