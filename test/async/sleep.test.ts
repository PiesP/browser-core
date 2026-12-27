import { describe, expect, it, vi } from 'vite-plus/test';
import { sleep } from '../../src/async/sleep.js';

describe('sleep', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves immediately for zero ms without scheduling a timer', async () => {
    const resolved = vi.fn();
    void sleep(0).then(resolved);
    await Promise.resolve();
    expect(resolved).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('resolves at the requested delay and never earlier', async () => {
    const resolved = vi.fn();
    void sleep(100).then(resolved);
    await vi.advanceTimersByTimeAsync(99);
    expect(resolved).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(resolved).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects immediately if signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(sleep(100, controller.signal)).rejects.toThrow('aborted');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects when signal is aborted mid-wait', async () => {
    const controller = new AbortController();
    const promise = sleep(500, controller.signal);
    await vi.advanceTimersByTimeAsync(50);
    expect(vi.getTimerCount()).toBe(1);
    controller.abort();
    await expect(promise).rejects.toBe(controller.signal.reason);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears an aborted timer without affecting the next sleep', async () => {
    const controller = new AbortController();
    const promise = sleep(200, controller.signal);
    controller.abort();
    await expect(promise).rejects.toThrow();
    expect(vi.getTimerCount()).toBe(0);

    const next = new AbortController();
    const resolved = vi.fn();
    void sleep(50, next.signal).then(resolved);
    await vi.advanceTimersByTimeAsync(49);
    expect(resolved).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(resolved).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
