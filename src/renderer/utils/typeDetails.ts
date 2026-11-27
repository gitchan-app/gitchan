import i18n from '../i18n';
import type { TypeDetails } from '../types';

/**
 * Resolve the display strings of a {@link TypeDetails} entry.
 *
 * The filter/reason tables stay the single source of truth for the stable
 * English `title` (used for DOM names, `data-testid` values and sort order),
 * while `titleKey` / `descriptionKey` carry the i18n keys. Calling this at
 * render time - from a component that also calls `useTranslation()` so it
 * re-renders on `languageChanged` - keeps the visible labels in sync with the
 * selected language.
 */
export function translateTypeDetails(details: TypeDetails): TypeDetails {
  return {
    title: details.titleKey
      ? i18n.t(details.titleKey, { defaultValue: details.title })
      : details.title,
    description: details.descriptionKey
      ? i18n.t(details.descriptionKey, { defaultValue: details.description })
      : details.description,
  };
}
