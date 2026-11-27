import i18n from '../i18n';
import type { TypeDetails } from '../types';
import { translateTypeDetails } from './typeDetails';

describe('renderer/utils/typeDetails.ts', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('should keep the English strings when no i18n keys are declared', () => {
    expect(translateTypeDetails({ title: 'Draft' })).toEqual({
      title: 'Draft',
      description: undefined,
    });
  });

  it('should resolve the i18n keys for the selected language', async () => {
    const details: TypeDetails = {
      title: 'Open',
      description: 'Open or reopened',
      titleKey: 'filters.state.open',
      descriptionKey: 'filters.state.openDescription',
    };

    expect(translateTypeDetails(details)).toEqual({
      title: 'Open',
      description: 'Open or reopened',
    });

    await i18n.changeLanguage('ko');

    expect(translateTypeDetails(details)).toEqual({
      title: '열림',
      description: '열림 또는 다시 열림',
    });

    await i18n.changeLanguage('ja');

    expect(translateTypeDetails(details)).toEqual({
      title: 'オープン',
      description: 'オープンまたは再オープン',
    });
  });

  it('should fall back to the English table for unknown i18n keys', () => {
    expect(
      translateTypeDetails({
        title: 'Fallback Title',
        description: 'Fallback description',
        titleKey: 'filters.state.notAKey',
        descriptionKey: 'filters.state.alsoNotAKey',
      }),
    ).toEqual({
      title: 'Fallback Title',
      description: 'Fallback description',
    });
  });
});
