import i18n, {
  changeLanguage,
  getCurrentLanguage,
  LANGUAGE_STORAGE_KEY,
} from './i18n';

describe('renderer/i18n.ts', () => {
  afterEach(async () => {
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    await i18n.changeLanguage('en');
  });

  it('should never cache the detected language', () => {
    // Caching the *detected* language would make `init()` write
    // `gitchan-language` on first launch, so the selector would show the OS
    // language instead of "System" and stop following OS language changes.
    expect(i18n.options.detection.caches).toEqual([]);
    expect(i18n.options.detection.lookupLocalStorage).toBe(
      LANGUAGE_STORAGE_KEY,
    );
  });

  it('should not have written a language during initialisation', () => {
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
    expect(getCurrentLanguage()).toBe('system');
  });

  it('should pin the language to english under test', () => {
    expect(i18n.options.lng).toBe('en');
    expect(i18n.language).toBe('en');
  });

  describe('changeLanguage', () => {
    it('should store an explicitly chosen language', () => {
      changeLanguage('ja');

      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ja');
      expect(i18n.language).toBe('ja');
      expect(getCurrentLanguage()).toBe('ja');
    });

    it('should clear the stored language when following the system', () => {
      changeLanguage('ko');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ko');

      changeLanguage('system');

      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
      expect(getCurrentLanguage()).toBe('system');
      // jest.setup pins `navigator.language` to `en-US`.
      expect(i18n.language).toBe('en');
    });

    it('should fall back to english for an unsupported system language', () => {
      Object.defineProperty(window.navigator, 'language', {
        configurable: true,
        value: 'fr-FR',
      });

      changeLanguage('system');

      expect(i18n.language).toBe('en');

      Object.defineProperty(window.navigator, 'language', {
        configurable: true,
        value: 'en-US',
      });
    });
  });

  describe('getCurrentLanguage', () => {
    it('should ignore an unsupported stored language', () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'fr');

      expect(getCurrentLanguage()).toBe('system');
    });
  });
});
