import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { detectLocale, normalizeLocale } from '../../src/locale/detect';

describe('normalizeLocale', () => {
  it('returns exact match for lowercase code', () => {
    expect(normalizeLocale('ko')).toBe('ko');
  });

  it('returns exact match for uppercase code', () => {
    expect(normalizeLocale('EN')).toBe('en');
  });

  it('returns language-region match', () => {
    expect(normalizeLocale('zh-CN')).toBe('zh-CN');
  });

  it('returns base match for 2-letter prefix', () => {
    expect(normalizeLocale('zh-TW')).toBe('zh-CN');
  });

  it('returns null for unsupported locale', () => {
    expect(normalizeLocale('fr')).toBeNull();
  });

  it('returns null for gibberish', () => {
    expect(normalizeLocale('xyz')).toBeNull();
    expect(normalizeLocale('enochian')).toBeNull();
    expect(normalizeLocale('jargon')).toBeNull();
    expect(normalizeLocale('arbitrary')).toBeNull();
  });

  it('returns null for empty or whitespace-only input', () => {
    expect(normalizeLocale('')).toBeNull();
    expect(normalizeLocale('   ')).toBeNull();
  });

  it('returns null for non-string and oversized runtime inputs', () => {
    expect(normalizeLocale({ code: 'en' } as unknown as string)).toBeNull();
    expect(normalizeLocale('x'.repeat(65))).toBeNull();
    expect(normalizeLocale(`${' '.repeat(64)}en`)).toBeNull();
  });

  it('ignores surrounding whitespace', () => {
    expect(normalizeLocale('  ko-KR  ')).toBe('ko');
  });

  it('handles region codes for supported languages', () => {
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('ko-KR')).toBe('ko');
    expect(normalizeLocale('ja-JP')).toBe('ja');
    expect(normalizeLocale('es-ES')).toBe('es');
    expect(normalizeLocale('ar-SA')).toBe('ar');
  });
});

describe('detectLocale', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses the same fallback after an unsupported list for globals and injected values', () => {
    vi.stubGlobal('navigator', { languages: ['fr'], language: 'ko-KR' });
    expect(detectLocale()).toBe('ko');
    expect(detectLocale({ languages: ['fr'], singleLanguage: 'ko-KR' })).toBe('ko');
    expect(detectLocale({ languages: ['fr'], defaultLocale: 'es' })).toBe('es');
  });

  it('continues to the next source when a browser API throws', () => {
    vi.stubGlobal('chrome', {
      i18n: {
        getUILanguage() {
          throw new Error('unavailable');
        },
      },
    });
    vi.stubGlobal('navigator', { languages: ['ja'], language: 'ko' });
    expect(detectLocale()).toBe('ja');
    vi.stubGlobal('navigator', {
      get languages(): never {
        throw new Error('unavailable');
      },
      language: 'ko',
    });
    expect(detectLocale()).toBe('ko');
  });

  it('does not read lower priority sources after a match', () => {
    const read = vi.fn();
    vi.stubGlobal('chrome', { i18n: { getUILanguage: () => 'es' } });
    vi.stubGlobal('navigator', {
      get languages() {
        return read();
      },
    });
    expect(detectLocale()).toBe('es');
    expect(read).not.toHaveBeenCalled();
  });

  it('uses platformUI language first', () => {
    const result = detectLocale({
      platformUILanguage: 'ko',
      languages: ['en-US', 'en'],
    });
    expect(result).toBe('ko');
  });

  it('uses navigator.languages order', () => {
    const result = detectLocale({
      languages: ['ko-KR', 'en'],
    });
    expect(result).toBe('ko');
  });

  it('falls back to second language when first is unsupported', () => {
    const result = detectLocale({
      languages: ['fr', 'de', 'ko'],
    });
    expect(result).toBe('ko');
  });

  it('falls back to DEFAULT_LOCALE when nothing matches', () => {
    const result = detectLocale({
      languages: ['fr', 'de'],
    });
    expect(result).toBe('en');
  });

  it('uses singleLanguage as fallback', () => {
    const result = detectLocale({
      singleLanguage: 'ja',
    });
    expect(result).toBe('ja');
  });

  it('prefers platformUI over singleLanguage', () => {
    const result = detectLocale({
      platformUILanguage: 'es',
      singleLanguage: 'en',
    });
    expect(result).toBe('es');
  });

  it('handles zh-TW → zh-CN mapping', () => {
    const result = detectLocale({
      languages: ['zh-TW', 'en'],
    });
    expect(result).toBe('zh-CN');
  });

  it('returns DEFAULT_LOCALE for empty options', () => {
    const result = detectLocale({});
    expect(result).toBe('en');
  });

  it('does not read global navigator when language sources are injected', () => {
    const result = detectLocale({
      languages: ['fr'],
      singleLanguage: '',
      defaultLocale: 'ja',
    });

    expect(result).toBe('ja');
  });

  it('normalizes or rejects an invalid runtime default locale', () => {
    expect(
      detectLocale({
        languages: ['fr'],
        defaultLocale: 'ja-JP' as unknown as 'ja',
      })
    ).toBe('ja');
    expect(
      detectLocale({
        languages: ['fr'],
        defaultLocale: 'fr' as unknown as 'en',
      })
    ).toBe('en');
  });
});
