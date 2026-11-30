import { REASON_TYPE_DETAILS } from '../utils/reason';
import enTranslation from './en/translation.json';
import jaTranslation from './ja/translation.json';
import koTranslation from './ko/translation.json';

type TranslationTree = { [key: string]: string | TranslationTree };

function flatten(tree: TranslationTree, prefix = ''): Map<string, string> {
  const entries = new Map<string, string>();

  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (typeof value === 'string') {
      entries.set(path, value);
    } else {
      for (const [nestedPath, nestedValue] of flatten(value, path)) {
        entries.set(nestedPath, nestedValue);
      }
    }
  }

  return entries;
}

const locales = {
  en: flatten(enTranslation as TranslationTree),
  ko: flatten(koTranslation as TranslationTree),
  ja: flatten(jaTranslation as TranslationTree),
};

describe('renderer/locales', () => {
  const englishKeys = [...locales.en.keys()].sort();

  it('should have at least one translation key', () => {
    expect(englishKeys.length).toBeGreaterThan(0);
  });

  for (const locale of ['ko', 'ja'] as const) {
    it(`should have the same keys as en - ${locale}`, () => {
      expect([...locales[locale].keys()].sort()).toEqual(englishKeys);
    });
  }

  for (const [locale, entries] of Object.entries(locales)) {
    it(`should not have any empty values - ${locale}`, () => {
      const empty = [...entries.entries()]
        .filter(([, value]) => value.trim() === '')
        .map(([key]) => key);

      expect(empty).toEqual([]);
    });
  }

  it('should have a mascot message for every notification reason', () => {
    const reasons = Object.keys(REASON_TYPE_DETAILS);

    for (const [locale, entries] of Object.entries(locales)) {
      const missing = reasons.filter(
        (reason) => !entries.has(`mascot.messages.${reason}`),
      );

      expect(`${locale}: ${missing.join(', ')}`).toBe(`${locale}: `);
    }
  });

  it('should keep the {{count}} placeholder in every mascot multiple message', () => {
    for (const [locale, entries] of Object.entries(locales)) {
      for (const key of [
        'mascot.messages.multipleFew',
        'mascot.messages.multipleSome',
        'mascot.messages.multipleMany',
      ]) {
        expect(`${locale}: ${entries.get(key)}`).toContain('{{count}}');
      }
    }
  });
});
