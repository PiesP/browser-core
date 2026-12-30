/**
 * Locale detection — unified browser locale detection across all projects.
 *
 * Priority order:
 * 1. Platform-provided UI language hint (chrome.i18n.getUILanguage() in extension context)
 * 2. navigator.languages[] — user's ordered accept-language list
 * 3. navigator.language — single fallback
 *
 * MIT License
 * Copyright (c) 2025-2026 PiesP
 */

import { DEFAULT_LOCALE, LOCALE_CODES } from './constants';
import type { Locale } from './types';

const MAX_LOCALE_CODE_LENGTH = 64;

/** Match an exact supported identifier, without normalization or the 'auto' setting. */
export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && LOCALE_CODES.some((code) => code === value);
}

/** Minimal chrome.i18n API shape for platform UI language detection. */
declare const chrome:
  | {
      i18n?: { getUILanguage?: () => string };
    }
  | undefined;

/** Options for locale detection, primarily for testability injection. */
export interface DetectOptions {
  /** Override for navigator.languages (for testing / SSR) */
  readonly languages?: readonly string[];
  /** Override for navigator.language (for testing / SSR) */
  readonly singleLanguage?: string;
  /** Override for chrome.i18n.getUILanguage (extension context, for testing) */
  readonly platformUILanguage?: string | undefined;
  /** Override for the default fallback locale (default: DEFAULT_LOCALE) */
  readonly defaultLocale?: Locale;
}

/**
 * Normalize a raw locale string to a supported Locale code.
 * Returns null if no supported locale can be derived.
 *
 * Matching strategy:
 * 1. Exact match (e.g. 'ko' → 'ko')
 * 2. Language-region abbreviation match (e.g. 'zh-CN' → 'zh-CN')
 * 3. 2-letter base prefix match (e.g. 'zh-TW' → 'zh-CN')
 */
export function normalizeLocale(code: string): Locale | null {
  if (typeof code !== 'string') return null;
  if (code.length > MAX_LOCALE_CODE_LENGTH) return null;
  const normalizedCode = code.trim();
  if (!normalizedCode) return null;
  if (!/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(normalizedCode)) return null;

  const lower = normalizedCode.toLowerCase();

  // Exact match
  const exact = LOCALE_CODES.find((l) => l.toLowerCase() === lower);
  if (exact) return exact;

  // Primary-language match (e.g., 'zh-TW' → 'zh-CN', 'en-US' → 'en').
  const primaryLanguage = lower.split('-', 1)[0];
  const baseMatch = LOCALE_CODES.find(
    (locale) => locale.toLowerCase().split('-', 1)[0] === primaryLanguage
  );
  if (baseMatch) return baseMatch;

  return null;
}

// An unavailable extension API must not mask the remaining browser preferences.
function readSource<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/**
 * Detect the best-supported locale from the browser environment.
 *
 * Priority order:
 * 1. Platform-provided UI language (chrome.i18n.getUILanguage in extension context)
 * 2. navigator.languages[] — user's ordered preference list
 * 3. navigator.language — single fallback
 *
 * Falls back to DEFAULT_LOCALE if nothing matches.
 */
export function detectLocale(options: DetectOptions = {}): Locale {
  const hasInjectedLanguageSource =
    Object.prototype.hasOwnProperty.call(options, 'platformUILanguage') ||
    Object.prototype.hasOwnProperty.call(options, 'languages') ||
    Object.prototype.hasOwnProperty.call(options, 'singleLanguage');

  const platform = hasInjectedLanguageSource
    ? options.platformUILanguage
    : readSource(() =>
        typeof chrome === 'undefined' ? undefined : chrome.i18n?.getUILanguage?.()
      );
  const uiLocale = platform && normalizeLocale(platform);
  if (uiLocale) return uiLocale;

  const languages = hasInjectedLanguageSource
    ? options.languages
    : readSource(() => globalThis.navigator?.languages);
  for (const language of languages ?? []) {
    const normalized = normalizeLocale(language);
    if (normalized) return normalized;
  }

  const single = hasInjectedLanguageSource
    ? options.singleLanguage
    : readSource(() => globalThis.navigator?.language);
  return (
    (single && normalizeLocale(single)) ||
    normalizeLocale(options.defaultLocale ?? DEFAULT_LOCALE) ||
    DEFAULT_LOCALE
  );
}
