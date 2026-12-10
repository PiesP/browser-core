import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vite-plus/test';
import * as core from '@piesp/browser-core';
import * as asyncApi from '@piesp/browser-core/async';
import * as designApi from '@piesp/browser-core/design';
import * as errorApi from '@piesp/browser-core/error';
import * as eventsApi from '@piesp/browser-core/events';
import * as localeApi from '@piesp/browser-core/locale';
import * as loggingApi from '@piesp/browser-core/logging';
import * as utilApi from '@piesp/browser-core/util';

const runtimeSubpathApis = [
  asyncApi,
  designApi,
  errorApi,
  eventsApi,
  localeApi,
  loggingApi,
  utilApi,
] as const;

describe('user-facing public API', () => {
  it('exposes the documented feature groups from the package entry point', () => {
    expect(typeof core.sleep).toBe('function');
    expect(typeof core.debounce).toBe('function');

    expect(core.DESIGN_FAMILY.name).toBe('Quiet Instruments');
    expect(core.DESIGN_PRODUCTS).toEqual(['wmc', 'xeg', 'ytco']);
    expect(core.DESIGN_ICON_CONTRACT.viewBox).toBe('0 0 24 24');
    expect(typeof core.getOperationPresentation).toBe('function');
    expect(typeof core.shouldHandleGlobalShortcut).toBe('function');

    expect(typeof core.getErrorMessage).toBe('function');
    expect(typeof core.isAbortError).toBe('function');
    expect(typeof core.isCancellationError).toBe('function');
    expect(typeof core.mergeAbortSignals).toBe('function');
    expect(typeof core.mergeAbortSignalsWithCleanup).toBe('function');
    expect(typeof core.throwIfAborted).toBe('function');

    expect(core.DEFAULT_LOCALE).toBe('en');
    expect(core.SUPPORTED_LOCALES.length).toBeGreaterThan(0);
    expect(typeof core.detectLocale).toBe('function');
    expect(typeof core.isLocale).toBe('function');
    expect(typeof core.normalizeLocale).toBe('function');
    expect(typeof core.formatFileSize).toBe('function');
    expect(typeof core.formatDuration).toBe('function');

    expect(typeof core.createConsoleLogger).toBe('function');
    expect(typeof core.createNoopLogger).toBe('function');
    expect(typeof core.createId).toBe('function');
    expect(typeof core.clamp).toBe('function');
    expect(typeof core.clampIndex).toBe('function');
    expect(typeof core.ResizableByteLimitedCache).toBe('function');
  });

  it('keeps every documented subpath aligned with the main entry point', () => {
    expect(asyncApi.sleep).toBe(core.sleep);
    expect(asyncApi.debounce).toBe(core.debounce);
    expect(designApi.DESIGN_FAMILY).toBe(core.DESIGN_FAMILY);
    expect(designApi.QUIET_INSTRUMENTS_TOKENS).toBe(core.QUIET_INSTRUMENTS_TOKENS);
    expect(errorApi.getErrorMessage).toBe(core.getErrorMessage);
    expect(errorApi.mergeAbortSignals).toBe(core.mergeAbortSignals);
    expect(errorApi.mergeAbortSignalsWithCleanup).toBe(core.mergeAbortSignalsWithCleanup);
    expect(eventsApi.MessageBus).toBe(core.MessageBus);
    expect(eventsApi.createEventEmitter).toBe(core.createEventEmitter);
    expect(localeApi.formatFileSize).toBe(core.formatFileSize);
    expect(localeApi.isLocale).toBe(core.isLocale);
    expect(localeApi.formatDuration).toBe(core.formatDuration);
    expect(loggingApi.createConsoleLogger).toBe(core.createConsoleLogger);
    expect(loggingApi.createNoopLogger).toBe(core.createNoopLogger);
    expect(utilApi.createId).toBe(core.createId);
    expect(utilApi.clamp).toBe(core.clamp);
    expect(utilApi.clampIndex).toBe(core.clampIndex);
    expect(utilApi.ResizableByteLimitedCache).toBe(core.ResizableByteLimitedCache);
  });

  it('re-exports every runtime subpath export from the main entry point', () => {
    for (const api of runtimeSubpathApis) {
      for (const [name, value] of Object.entries(api)) {
        expect(core).toHaveProperty(name, value);
      }
    }
  });

  it('publishes the events entry point as a resolvable package subpath', () => {
    const bus = new eventsApi.MessageBus<string>();

    expect(bus.subscriberCount).toBe(0);
    expect(typeof bus.publishAsync).toBe('function');
  });

  it.each([
    ['tokens.css', '../src/design/generated/tokens.css'],
    ['tokens.json', '../src/design/quiet-instruments.tokens.json'],
  ])('resolves the %s subpath to its canonical asset', (name, asset) => {
    const resolve = createRequire(import.meta.url).resolve;
    expect(resolve(`@piesp/browser-core/design/${name}`)).toBe(
      fileURLToPath(new URL(asset, import.meta.url))
    );
  });

  it('supports the shared user flow of clamping and presenting a value', () => {
    const normalized = core.clamp(125, 0, 100);
    expect(core.formatFileSize(normalized * 1024, 'en')).toBe('100 KB');
    expect(core.formatDuration(1500, 'en')).toBe('1.5s');
  });
});
