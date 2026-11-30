import '@testing-library/jest-dom';

/**
 * Primer React testing helpers (per docs)
 * - https://primer.style/product/getting-started/react/#testing
 * - https://github.com/primer/react/blob/main/packages/react/src/utils/test-helpers.tsx
 */
import '@primer/react/test-helpers';

import i18n, { LANGUAGE_STORAGE_KEY } from '../i18n';
import { createMascotApiMock } from './mascot-api-mock';

/**
 * Pin the locale used by every test suite.
 *
 * `../i18n` is initialised with an explicit `lng: 'en'` under `NODE_ENV=test`,
 * which stops the browser language detector from running at all. These two
 * overrides remove the remaining ways the host machine could leak in: a
 * non-English `navigator.language` (read by `changeLanguage('system')`) and a
 * `gitchan-language` value left behind in jsdom's `localStorage`. Without this,
 * every snapshot would render Korean or Japanese on a non-English machine.
 */
Object.defineProperty(window.navigator, 'language', {
  configurable: true,
  value: 'en-US',
});

Object.defineProperty(window.navigator, 'languages', {
  configurable: true,
  value: ['en-US'],
});

beforeAll(async () => {
  localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  await i18n.changeLanguage('en');
});

/**
 * Gitify context bridge API
 */
window.gitify = {
  app: {
    version: jest.fn().mockResolvedValue('v0.0.1'),
    hide: jest.fn(),
    quit: jest.fn(),
    show: jest.fn(),
  },
  twemojiDirectory: jest.fn().mockResolvedValue('/mock/images/assets'),
  openExternalLink: jest.fn(),
  decryptValue: jest.fn().mockResolvedValue('decrypted'),
  encryptValue: jest.fn().mockResolvedValue('encrypted'),
  platform: {
    isLinux: jest.fn().mockReturnValue(false),
    isMacOS: jest.fn().mockReturnValue(true),
    isWindows: jest.fn().mockReturnValue(false),
  },
  zoom: {
    getLevel: jest.fn(),
    setLevel: jest.fn(),
  },
  tray: {
    updateColor: jest.fn(),
    updateTitle: jest.fn(),
    useAlternateIdleIcon: jest.fn(),
    useUnreadActiveIcon: jest.fn(),
  },
  mascot: createMascotApiMock(),
  webhook: {
    get: jest.fn().mockResolvedValue({
      settings: {
        enabled: false,
        publicOrigin: '',
        route: '/webhooks/github',
        repository: '',
      },
      listening: false,
      hasSecret: false,
      lastDeliveryAt: null,
    }),
    save: jest.fn(),
    reset: jest.fn().mockResolvedValue({}),
    copyAddress: jest.fn(),
    onDelivery: jest.fn(() => () => {}),
    onRefresh: jest.fn(() => () => {}),
  },
  notificationSoundPath: jest.fn(),
  notificationSoundPathByType: jest.fn(),
  onAuthCallback: jest.fn(),
  onResetApp: jest.fn(),
  onSystemThemeUpdate: jest.fn(),
  setAutoLaunch: jest.fn(),
  setKeyboardShortcut: jest.fn(),
  raiseNativeNotification: jest.fn(),
};

globalThis.HTMLMediaElement.prototype.play = jest.fn();

globalThis.matchMedia = (query: string): MediaQueryList => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {}, // deprecated
  removeListener: () => {}, // deprecated
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
});
