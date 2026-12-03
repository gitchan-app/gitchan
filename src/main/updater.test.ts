import { dialog, shell } from 'electron';
import type { Menubar } from 'menubar';

import { APPLICATION } from '../shared/constants';
import { logError, logInfo, logWarn } from '../shared/logger';

jest.mock('../shared/logger', () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));

import MenuBuilder from './menu';
import {
  DEFAULT_DOWNLOAD_PAGE_URL,
  type MacSignature,
  type UpdatePolicy,
} from './update-policy';
import AppUpdater, { type AppUpdaterDeps } from './updater';

// Mock electron-updater with an EventEmitter-like interface
type UpdateDownloadedEvent = { releaseName: string };
type ListenerArgs = UpdateDownloadedEvent | object | undefined;
type Listener = (arg: ListenerArgs) => void;
type ListenerMap = Record<string, Listener[]>;
const listeners: ListenerMap = {};

jest.mock('../shared/mascot-rigs', () => ({
  ...jest.requireActual('../shared/mascot-rigs'),
  get MASCOT_EDITION() {
    return process.env.GITCHAN_TEST_EDITION ?? 'personal';
  },
}));

jest.mock('electron-updater', () => ({
  autoUpdater: {
    on: jest.fn((event: string, cb: Listener) => {
      if (!listeners[event]) {
        listeners[event] = [];
      }
      listeners[event].push(cb);
      return this;
    }),
    checkForUpdatesAndNotify: jest.fn().mockResolvedValue(undefined),
    checkForUpdates: jest.fn().mockResolvedValue(undefined),
    setFeedURL: jest.fn(),
    netSession: { webRequest: { onBeforeRequest: jest.fn() } },
    quitAndInstall: jest.fn(),
  },
}));

// Mock electron (dialog + basic Menu API used by MenuBuilder constructor)
jest.mock('electron', () => {
  const MenuItem = jest.fn().mockImplementation((opts: unknown) => opts);
  return {
    dialog: { showMessageBox: jest.fn() },
    MenuItem,
    Menu: { buildFromTemplate: jest.fn() },
    shell: { openExternal: jest.fn() },
  };
});

// Utility to emit mocked autoUpdater events
const emit = (event: string, arg?: ListenerArgs) => {
  for (const cb of listeners[event] || []) {
    cb(arg);
  }
};

// Re-import autoUpdater after mocking
import { autoUpdater } from 'electron-updater';

describe('main/updater.ts', () => {
  let menubar: Menubar;
  class TestMenuBuilder extends MenuBuilder {
    public setCheckForUpdatesMenuVisibility = jest.fn();
    public setCheckForUpdatesMenuEnabled = jest.fn();
    public setNoUpdateAvailableMenuVisibility = jest.fn();
    public setUpdateAvailableMenuVisibility = jest.fn();
    public setUpdateReadyForInstallMenuVisibility = jest.fn();
    public setCheckForUpdatesHandler = jest.fn();
    public setUpdateAvailableHandler = jest.fn();
  }

  const clickCheckForUpdates = async () => {
    const handler = menuBuilder.setCheckForUpdatesHandler.mock.calls.at(
      -1,
    )?.[0] as () => void;
    handler();
    await flushPromises();
  };

  let menuBuilder: TestMenuBuilder;
  let updater: AppUpdater;

  const policy = (overrides: Partial<UpdatePolicy> = {}): UpdatePolicy => ({
    enabled: true,
    channel: 'stable',
    feedUrl: null,
    downloadPageUrl: DEFAULT_DOWNLOAD_PAGE_URL,
    decidedBy: 'default',
    warnings: [],
    ...overrides,
  });

  const unsignedMac: MacSignature = { signed: false, teamId: null };
  const signedMac: MacSignature = { signed: true, teamId: 'ABCDE12345' };

  const createUpdater = (deps: Partial<AppUpdaterDeps> = {}) =>
    new AppUpdater(menubar, menuBuilder, {
      platform: 'linux',
      loadPolicy: () => policy(),
      checkMacSignature: jest.fn().mockResolvedValue(unsignedMac),
      ...deps,
    });

  // Lets promise callbacks such as dialog results run.
  const flushPromises = () => new Promise((r) => setTimeout(r, 0));

  beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(listeners)) {
      delete listeners[k];
    }
    Object.assign(autoUpdater, {
      allowPrerelease: false,
      autoDownload: true,
      autoInstallOnAppQuit: true,
    });

    menubar = {
      app: {
        isPackaged: true,
        // updater.initialize is now only called after app is ready externally
        on: jest.fn(),
      },
      tray: { setToolTip: jest.fn() },
    } as unknown as Menubar;

    menuBuilder = new TestMenuBuilder(menubar);
    updater = createUpdater();

    // The daily check timer would keep the test worker alive.
    jest
      .spyOn(globalThis, 'setInterval')
      .mockImplementation(() => 0 as unknown as NodeJS.Timeout);
  });

  afterEach(() => {
    delete process.env.GITCHAN_TEST_EDITION;
    jest.restoreAllMocks();
  });

  describe('company update session', () => {
    it('cancels redirects and payload requests outside the configured HTTPS origin', async () => {
      process.env.GITCHAN_TEST_EDITION = 'company';
      const feedUrl = 'https://updates.example.com:8443/company/';
      await createUpdater({ loadPolicy: () => policy({ feedUrl }) }).start();

      const onBeforeRequest = jest.mocked(
        autoUpdater.netSession.webRequest.onBeforeRequest,
      );
      const listener = onBeforeRequest.mock.calls[0][0] as (
        details: { url: string },
        callback: (result: { cancel: boolean }) => void,
      ) => void;
      const verify = (url: string, cancel: boolean) => {
        const respond = jest.fn();
        listener({ url }, respond);
        expect(respond).toHaveBeenCalledWith({ cancel });
      };

      verify(`${feedUrl}latest-mac.yml`, false);
      verify(
        'https://updates.example.com:8443/redirected/installer.zip',
        false,
      );
      verify('https://redirect.example.com/redirected/installer.zip', true);
      verify(
        'https://github.com/gitchan-app/gitchan/releases/latest/download/latest-mac.yml',
        true,
      );
      verify('https://updates.example.com/company/latest-mac.yml', true);
      verify('http://updates.example.com:8443/company/latest-mac.yml', true);
      expect(menuBuilder.setCheckForUpdatesMenuVisibility).toHaveBeenCalledWith(
        true,
      );
    });

    it('keeps the menu hidden and makes no requests when policy is off', async () => {
      process.env.GITCHAN_TEST_EDITION = 'company';
      await createUpdater({
        loadPolicy: () => policy({ enabled: false }),
      }).start();
      expect(menuBuilder.setCheckForUpdatesMenuVisibility).toHaveBeenCalledWith(
        false,
      );
      expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
      expect(
        autoUpdater.netSession.webRequest.onBeforeRequest,
      ).not.toHaveBeenCalled();
    });

    it('leaves a personal generic feed on the original request path', async () => {
      const feedUrl = 'https://updates.example.com/personal/';
      await createUpdater({ loadPolicy: () => policy({ feedUrl }) }).start();
      expect(autoUpdater.setFeedURL).toHaveBeenCalledWith({
        provider: 'generic',
        url: feedUrl,
      });
      expect(
        autoUpdater.netSession.webRequest.onBeforeRequest,
      ).not.toHaveBeenCalled();
    });
  });

  describe('update available dialog', () => {
    it('shows dialog with expected message and does NOT install when user chooses Later', async () => {
      (dialog.showMessageBox as jest.Mock).mockResolvedValue({ response: 1 }); // "Later"

      await updater.start();

      // Simulate update downloaded event
      const releaseName = 'v1.2.3';
      emit('update-downloaded', { releaseName });

      expect(dialog.showMessageBox).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining(
            `${APPLICATION.NAME} ${releaseName} has been downloaded`,
          ),
          buttons: ['Restart', 'Later'],
        }),
      );
      expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
      // Menu state updates invoked
      expect(menuBuilder.setUpdateAvailableMenuVisibility).toHaveBeenCalledWith(
        false,
      );
      expect(
        menuBuilder.setUpdateReadyForInstallMenuVisibility,
      ).toHaveBeenCalledWith(true);
    });

    it('invokes quitAndInstall when user clicks Restart', async () => {
      (dialog.showMessageBox as jest.Mock).mockResolvedValue({ response: 0 }); // "Restart"

      await updater.start();
      emit('update-downloaded', { releaseName: 'v9.9.9' });
      // Allow then() of showMessageBox promise to resolve
      await Promise.resolve();

      expect(autoUpdater.quitAndInstall).toHaveBeenCalled();
    });
  });

  describe('update event handlers & scheduling', () => {
    it('skips when app is not packaged', async () => {
      Object.defineProperty(menubar.app, 'isPackaged', { value: false });
      await updater.start();
      expect(logInfo).toHaveBeenCalledWith(
        'app updater',
        'Skipping updater since app is in development mode',
      );
      expect(autoUpdater.checkForUpdatesAndNotify).not.toHaveBeenCalled();
    });

    it('handles checking-for-update', async () => {
      await updater.start();
      emit('checking-for-update');
      expect(menuBuilder.setCheckForUpdatesMenuEnabled).toHaveBeenCalledWith(
        false,
      );
      expect(
        menuBuilder.setNoUpdateAvailableMenuVisibility,
      ).toHaveBeenCalledWith(false);
    });

    it('handles update-available', async () => {
      await updater.start();
      emit('update-available');
      expect(menuBuilder.setUpdateAvailableMenuVisibility).toHaveBeenCalledWith(
        true,
      );
      expect(menubar.tray.setToolTip).toHaveBeenCalledWith(
        expect.stringContaining('A new update is available'),
      );
    });

    it('handles download-progress', async () => {
      await updater.start();
      emit('download-progress', { percent: 12.3456 });
      expect(menubar.tray.setToolTip).toHaveBeenCalledWith(
        expect.stringContaining('12.35%'),
      );
    });

    it('handles update-not-available', async () => {
      await updater.start();
      emit('update-not-available');
      expect(menuBuilder.setCheckForUpdatesMenuEnabled).toHaveBeenCalledWith(
        true,
      );
      expect(
        menuBuilder.setNoUpdateAvailableMenuVisibility,
      ).toHaveBeenCalledWith(true);
      expect(menuBuilder.setUpdateAvailableMenuVisibility).toHaveBeenCalledWith(
        false,
      );
      expect(
        menuBuilder.setUpdateReadyForInstallMenuVisibility,
      ).toHaveBeenCalledWith(false);
    });

    it('auto-hides "No updates available" after configured timeout', async () => {
      jest.useFakeTimers();
      try {
        await updater.start();

        menuBuilder.setNoUpdateAvailableMenuVisibility.mockClear();

        emit('update-not-available');
        // Immediately shows the message
        expect(
          menuBuilder.setNoUpdateAvailableMenuVisibility,
        ).toHaveBeenCalledWith(true);

        // Then hides it after the configured timeout
        jest.advanceTimersByTime(APPLICATION.UPDATE_NOT_AVAILABLE_DISPLAY_MS);
        expect(
          menuBuilder.setNoUpdateAvailableMenuVisibility,
        ).toHaveBeenLastCalledWith(false);
      } finally {
        jest.useRealTimers();
      }
    });

    it('clears pending hide timer when a new check starts', async () => {
      jest.useFakeTimers();
      try {
        await updater.start();
        menuBuilder.setNoUpdateAvailableMenuVisibility.mockClear();

        emit('update-not-available');
        // Message shown
        expect(
          menuBuilder.setNoUpdateAvailableMenuVisibility,
        ).toHaveBeenCalledWith(true);

        // New check should hide immediately and clear pending timeout
        emit('checking-for-update');
        expect(
          menuBuilder.setNoUpdateAvailableMenuVisibility,
        ).toHaveBeenLastCalledWith(false);

        const callsBefore =
          menuBuilder.setNoUpdateAvailableMenuVisibility.mock.calls.length;
        jest.advanceTimersByTime(
          APPLICATION.UPDATE_NOT_AVAILABLE_DISPLAY_MS * 2,
        );
        // No additional hide call due to cleared timeout
        expect(
          menuBuilder.setNoUpdateAvailableMenuVisibility.mock.calls.length,
        ).toBe(callsBefore);
      } finally {
        jest.useRealTimers();
      }
    });

    it('handles update-cancelled (reset state)', async () => {
      await updater.start();
      emit('update-cancelled');
      expect(menubar.tray.setToolTip).toHaveBeenCalledWith(APPLICATION.NAME);
      expect(menuBuilder.setCheckForUpdatesMenuEnabled).toHaveBeenCalledWith(
        true,
      );
    });

    it('handles error (reset + logError)', async () => {
      await updater.start();
      const err = new Error('failure');
      emit('error', err);
      expect(logError).toHaveBeenCalledWith(
        'auto updater',
        'Error checking for update',
        err,
      );
      expect(menubar.tray.setToolTip).toHaveBeenCalledWith(APPLICATION.NAME);
    });

    it('performs initial check and schedules periodic checks', async () => {
      const originalSetInterval = globalThis.setInterval;
      const setIntervalSpy = jest
        .spyOn(globalThis, 'setInterval')
        .mockImplementation(((fn: () => void) => {
          fn();
          return 0 as unknown as NodeJS.Timeout;
        }) as unknown as typeof setInterval);
      try {
        await updater.start();
        // initial + immediate scheduled invocation
        expect(
          (autoUpdater.checkForUpdatesAndNotify as jest.Mock).mock.calls.length,
        ).toBe(2);
        expect(setIntervalSpy).toHaveBeenCalledWith(
          expect.any(Function),
          APPLICATION.UPDATE_CHECK_INTERVAL_MS,
        );
      } finally {
        setIntervalSpy.mockRestore();
        globalThis.setInterval = originalSetInterval;
      }
    });
  });
  describe('update policy and modes', () => {
    it('logs policy warnings', async () => {
      updater = createUpdater({
        loadPolicy: () => policy({ warnings: ['unknown field'] }),
      });
      await updater.start();

      expect(logWarn).toHaveBeenCalledWith('app updater', 'unknown field');
    });

    it('makes no update requests when the policy turns updates off', async () => {
      updater = createUpdater({
        loadPolicy: () =>
          policy({ enabled: false, decidedBy: 'managed policy /p.json' }),
      });
      await updater.start();

      expect(autoUpdater.checkForUpdatesAndNotify).not.toHaveBeenCalled();
      expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
      expect(autoUpdater.on).not.toHaveBeenCalled();
      expect(logInfo).toHaveBeenCalledWith(
        'app updater',
        'Automatic updates are off, set by managed policy /p.json',
      );
    });

    it('explains from the menu that updates are off and can open the download page', async () => {
      (dialog.showMessageBox as jest.Mock).mockResolvedValue({ response: 0 });
      updater = createUpdater({
        loadPolicy: () =>
          policy({
            enabled: false,
            decidedBy: 'managed policy /p.json',
            downloadPageUrl: 'https://intranet.example.com/gitchan',
          }),
      });
      await updater.start();
      await clickCheckForUpdates();

      expect(dialog.showMessageBox).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Automatic updates are turned off',
          detail: expect.stringContaining('Set by managed policy /p.json.'),
        }),
      );
      expect(shell.openExternal).toHaveBeenCalledWith(
        'https://intranet.example.com/gitchan',
      );
      expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
    });

    it('uses the prerelease channel and the generic feed from the policy', async () => {
      updater = createUpdater({
        loadPolicy: () =>
          policy({
            channel: 'prerelease',
            feedUrl: 'https://mirror.example.com/gitchan/',
          }),
      });
      await updater.start();

      expect(autoUpdater.allowPrerelease).toBe(true);
      expect(autoUpdater.setFeedURL).toHaveBeenCalledWith({
        provider: 'generic',
        url: 'https://mirror.example.com/gitchan/',
      });
      expect(autoUpdater.checkForUpdatesAndNotify).toHaveBeenCalledTimes(1);
    });

    it('keeps the GitHub feed and stable channel by default', async () => {
      await updater.start();

      expect(autoUpdater.allowPrerelease).toBe(false);
      expect(autoUpdater.setFeedURL).not.toHaveBeenCalled();
    });

    it('updates automatically on a signed macOS app', async () => {
      const checkMacSignature = jest.fn().mockResolvedValue(signedMac);
      updater = createUpdater({ platform: 'darwin', checkMacSignature });
      await updater.start();

      expect(checkMacSignature).toHaveBeenCalled();
      expect(autoUpdater.autoDownload).toBe(true);
      expect(autoUpdater.checkForUpdatesAndNotify).toHaveBeenCalledTimes(1);
    });

    it('does not check the signature on other platforms', async () => {
      const checkMacSignature = jest.fn();
      updater = createUpdater({ platform: 'win32', checkMacSignature });
      await updater.start();

      expect(checkMacSignature).not.toHaveBeenCalled();
    });
  });

  describe('unsigned macOS app', () => {
    beforeEach(() => {
      updater = createUpdater({ platform: 'darwin' });
    });

    it('checks without downloading or installing', async () => {
      await updater.start();

      expect(autoUpdater.autoDownload).toBe(false);
      expect(autoUpdater.autoInstallOnAppQuit).toBe(false);
      expect(autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1);
      expect(autoUpdater.checkForUpdatesAndNotify).not.toHaveBeenCalled();
      expect(logInfo).toHaveBeenCalledWith(
        'app updater',
        expect.stringContaining('has no Developer ID signature'),
      );
    });

    it('announces an available version and links to the download page', async () => {
      (dialog.showMessageBox as jest.Mock).mockResolvedValue({ response: 0 });
      await updater.start();

      emit('update-available', { version: '0.1.0' });

      expect(menuBuilder.setUpdateAvailableMenuVisibility).toHaveBeenCalledWith(
        true,
      );
      expect(menuBuilder.setCheckForUpdatesMenuEnabled).toHaveBeenCalledWith(
        true,
      );
      expect(menubar.tray.setToolTip).toHaveBeenCalledWith(
        expect.stringContaining('available on the download page'),
      );

      const handler = menuBuilder.setUpdateAvailableHandler.mock
        .calls[0][0] as () => void;
      handler();
      await flushPromises();

      expect(dialog.showMessageBox).toHaveBeenCalledWith(
        expect.objectContaining({
          message: `${APPLICATION.NAME} 0.1.0 is available`,
          buttons: ['Open download page', 'Later'],
        }),
      );
      expect(shell.openExternal).toHaveBeenCalledWith(
        DEFAULT_DOWNLOAD_PAGE_URL,
      );
      expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
    });

    it('shows the download dialog right away after a menu check finds a version', async () => {
      (dialog.showMessageBox as jest.Mock).mockResolvedValue({ response: 1 });
      await updater.start();
      (autoUpdater.checkForUpdates as jest.Mock).mockResolvedValueOnce({
        isUpdateAvailable: true,
        updateInfo: { version: '0.2.0' },
      });

      await clickCheckForUpdates();

      expect(dialog.showMessageBox).toHaveBeenCalledWith(
        expect.objectContaining({
          message: `${APPLICATION.NAME} 0.2.0 is available`,
        }),
      );
      expect(shell.openExternal).not.toHaveBeenCalled();
    });

    it('shows no dialog when a menu check finds nothing', async () => {
      await updater.start();
      (autoUpdater.checkForUpdates as jest.Mock).mockResolvedValueOnce({
        isUpdateAvailable: false,
        updateInfo: { version: '0.0.4' },
      });

      await clickCheckForUpdates();

      expect(autoUpdater.checkForUpdates).toHaveBeenCalledTimes(2);
      expect(dialog.showMessageBox).not.toHaveBeenCalled();
    });
  });

  describe('when no release is marked Latest', () => {
    const noLatest = Object.assign(new Error('Unable to find latest version'), {
      code: 'ERR_UPDATER_LATEST_VERSION_NOT_FOUND',
    });

    it('treats it as no update instead of an error', async () => {
      await updater.start();
      emit('error', noLatest);

      expect(logError).not.toHaveBeenCalled();
      expect(logInfo).toHaveBeenCalledWith(
        'auto updater',
        expect.stringContaining(
          'No release is available on the stable channel',
        ),
      );
      expect(
        menuBuilder.setNoUpdateAvailableMenuVisibility,
      ).toHaveBeenCalledWith(true);
    });

    it('does not log the rejected check as a failure', async () => {
      (autoUpdater.checkForUpdatesAndNotify as jest.Mock).mockRejectedValueOnce(
        noLatest,
      );
      await updater.start();

      expect(logError).not.toHaveBeenCalled();
    });

    it('still logs other failed checks', async () => {
      const failure = new Error('network down');
      (autoUpdater.checkForUpdatesAndNotify as jest.Mock).mockRejectedValueOnce(
        failure,
      );
      await updater.start();

      expect(logError).toHaveBeenCalledWith(
        'auto updater',
        'Update check failed (launch)',
        failure,
      );
    });
  });

  describe('menu check in automatic mode', () => {
    it('runs a check and notifies', async () => {
      await updater.start();
      await clickCheckForUpdates();

      expect(autoUpdater.checkForUpdatesAndNotify).toHaveBeenCalledTimes(2);
      expect(dialog.showMessageBox).not.toHaveBeenCalled();
    });
  });
});
