import zh from '../i18n/zh.json' with { type: 'json' };
import en from '../i18n/en.json' with { type: 'json' };

export const LOCALES = ['zh', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'zh';

const DICTS: Record<Locale, Record<string, string>> = { zh, en };

export type StringKey = keyof typeof zh;

export function t(
  locale: Locale,
  key: StringKey,
  vars?: Record<string, string | number>,
): string {
  const dict = DICTS[locale];
  const raw = dict[key as string];
  if (typeof raw !== 'string') return key as string;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, name) => {
    const v = vars[name];
    return v == null ? `{${name}}` : String(v);
  });
}

export function isLocale(s: string): s is Locale {
  return (LOCALES as readonly string[]).includes(s);
}
