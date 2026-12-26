import enCatalog from './locales/en.json';
import type { LocaleCode } from './locales';

export type RawCatalog = typeof enCatalog;
export type TranslationKey = Exclude<keyof RawCatalog, '_policyRevision'>;

const eagerModules = import.meta.glob('./locales/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Record<string, string>>;

export const ALL_CATALOGS: Partial<Record<LocaleCode, Record<string, string>>> = {};

for (const [modPath, content] of Object.entries(eagerModules)) {
  const match = /\/([^/]+)\.json$/.exec(modPath);
  if (match) {
    ALL_CATALOGS[match[1] as LocaleCode] = content;
  }
}

ALL_CATALOGS.en = enCatalog;

export function getCatalog(locale: LocaleCode): Record<string, string> {
  return ALL_CATALOGS[locale] ?? enCatalog;
}

export function tFor(
  locale: LocaleCode,
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  const catalog = getCatalog(locale);
  const template = catalog[key] ?? enCatalog[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, token: string) =>
    Object.prototype.hasOwnProperty.call(vars, token) ? String(vars[token]) : full,
  );
}
