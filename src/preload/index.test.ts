import { EVENTS, type IMascotSettings } from '../shared/events';

import { MASCOT_API_METHOD_NAMES } from '../renderer/__helpers__/mascot-api-mock';

// Mocks shared modules used inside preload
const sendMainEventMock = jest.fn();
const invokeMainEventMock = jest.fn();
const onRendererEventMock = jest.fn();
const logErrorMock = jest.fn();

jest.mock('./utils', () => ({
  sendMainEvent: (...args: unknown[]) => sendMainEventMock(...args),
  invokeMainEvent: (...args: unknown[]) => invokeMainEventMock(...args),
  onRendererEvent: (...args: unknown[]) => onRendererEventMock(...args),
}));

jest.mock('../shared/logger', () => ({
  logError: (...args: unknown[]) => logErrorMock(...args),
}));

// We'll reconfigure the electron mock per context isolation scenario.
const exposeInMainWorldMock = jest.fn();
const getZoomLevelMock = jest.fn(() => 1);
const setZoomLevelMock = jest.fn((_level: number) => undefined);

jest.mock('electron', () => ({
  contextBridge: {
    exposeInMainWorld: (key: string, value: unknown) =>
      exposeInMainWorldMock(key, value),
  },
  webFrame: {
    getZoomLevel: () => getZoomLevelMock(),
    setZoomLevel: (level: number) => setZoomLevelMock(level),
  },
}));

// Simple Notification stub
class MockNotification {
  static instances: MockNotification[] = [];
  public onclick: (() => void) | null = null;
  constructor(
    public title: string,
    public options: { body: string; silent: boolean },
  ) {
    MockNotification.instances.push(this);
  }
  triggerClick() {
    this.onclick?.();
  }
}

// Attach to global before importing preload
(global as unknown as { Notification: unknown }).Notification =
  MockNotification;

interface TestMascotApi {
  notify: (type: string, message: string) => void;
  setVisible: (visible: boolean) => void;
  changeModel: (modelId: string) => void;
  setScale: (scale: number) => void;
  setBadgeY: (y: number) => void;
  setWindowScale: (scale: number) => void;
  setBadgeCount: (count: number) => void;
  syncSettings: (settings: IMascotSettings) => void;
  resetPosition: () => void;
  onVisibilityChanged: (cb: (visible: boolean) => void) => void;
  onModelChanged: (cb: (modelId: string) => void) => void;
}

interface TestApi {
  tray: { updateColor: (n?: number) => void };
  mascot: TestMascotApi;
  openExternalLink: (u: string, f: boolean) => void;
  app: { version: () => Promise<string>; show?: () => void; hide?: () => void };
  onSystemThemeUpdate: (cb: (t: string) => void) => void;
  raiseNativeNotification: (t: string, b: string, u?: string) => unknown;
}

describe('preload/index', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // default to non-isolated environment for most tests
    (process as unknown as { contextIsolated?: boolean }).contextIsolated =
      false;
  });

  const importPreload = async () => {
    // Ensure a fresh module instance each time
    jest.resetModules();
    return await import('./index');
  };

  it('exposes api on window when context isolation disabled', async () => {
    await importPreload();

    const w = window as unknown as { gitify: Record<string, unknown> };

    expect(w.gitify).toBeDefined();
    expect(exposeInMainWorldMock).not.toHaveBeenCalled();
  });

  it('exposes api via contextBridge when context isolation enabled', async () => {
    (process as unknown as { contextIsolated?: boolean }).contextIsolated =
      true;
    await importPreload();

    expect(exposeInMainWorldMock).toHaveBeenCalledTimes(1);

    const [key, api] = exposeInMainWorldMock.mock.calls[0];
    expect(key).toBe('gitify');
    expect(api).toHaveProperty('openExternalLink');
  });

  it('tray.updateColor sends correct events', async () => {
    await importPreload();

    const api = (window as unknown as { gitify: TestApi }).gitify; // casting only in test boundary
    api.tray.updateColor(-1);

    expect(sendMainEventMock).toHaveBeenNthCalledWith(
      1,
      EVENTS.UPDATE_ICON_COLOR,
      -1,
    );
  });

  describe('mascot', () => {
    const getMascotApi = async () => {
      await importPreload();
      return (window as unknown as { gitify: TestApi }).gitify.mascot;
    };

    it('exposes exactly the methods mocked in jest.setup.ts', async () => {
      const mascot = await getMascotApi();

      // Keeps the jsdom test double in `src/renderer/__helpers__/jest.setup.ts`
      // in lockstep with the real context bridge API.
      expect(Object.keys(mascot).sort()).toEqual(
        [...MASCOT_API_METHOD_NAMES].sort(),
      );
    });

    it('notify sends the notification payload', async () => {
      const mascot = await getMascotApi();

      mascot.notify('mention', 'Someone mentioned you!');

      expect(sendMainEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_NEW_NOTIFICATION,
        { type: 'mention', message: 'Someone mentioned you!' },
      );
    });

    it('setVisible sends the visibility', async () => {
      const mascot = await getMascotApi();

      mascot.setVisible(false);

      expect(sendMainEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_SET_VISIBLE,
        false,
      );
    });

    it('changeModel sends the model id', async () => {
      const mascot = await getMascotApi();

      mascot.changeModel('mao');

      expect(sendMainEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_CHANGE_MODEL,
        'mao',
      );
    });

    it('setScale sends the scale', async () => {
      const mascot = await getMascotApi();

      mascot.setScale(120);

      expect(sendMainEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_SET_SCALE,
        120,
      );
    });

    it('setBadgeY sends the badge offset', async () => {
      const mascot = await getMascotApi();

      mascot.setBadgeY(80);

      expect(sendMainEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_SET_BADGE_Y,
        80,
      );
    });

    it('setWindowScale sends the window scale', async () => {
      const mascot = await getMascotApi();

      mascot.setWindowScale(150);

      expect(sendMainEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_SET_WINDOW_SCALE,
        150,
      );
    });

    it('setBadgeCount sends the badge count', async () => {
      const mascot = await getMascotApi();

      mascot.setBadgeCount(7);

      expect(sendMainEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_SET_BADGE_COUNT,
        7,
      );
    });

    it('syncSettings sends the full settings payload', async () => {
      const mascot = await getMascotApi();

      const settings: IMascotSettings = {
        model: 'haru',
        scale: 110,
        badgeY: 60,
        windowScale: 100,
        visible: true,
      };

      mascot.syncSettings(settings);

      expect(sendMainEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_SYNC_SETTINGS,
        settings,
      );
    });

    it('resetPosition sends the reset event without a payload', async () => {
      const mascot = await getMascotApi();

      mascot.resetPosition();

      expect(sendMainEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_RESET_POSITION,
      );
    });

    it('onVisibilityChanged registers a listener', async () => {
      const mascot = await getMascotApi();
      const callbackMock = jest.fn();

      mascot.onVisibilityChanged(callbackMock);

      expect(onRendererEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_VISIBILITY_CHANGED,
        expect.any(Function),
      );

      const listener = onRendererEventMock.mock.calls[0][1];
      listener({}, false);

      expect(callbackMock).toHaveBeenCalledWith(false);
    });

    it('onModelChanged registers a listener', async () => {
      const mascot = await getMascotApi();
      const callbackMock = jest.fn();

      mascot.onModelChanged(callbackMock);

      expect(onRendererEventMock).toHaveBeenCalledWith(
        EVENTS.MASCOT_MODEL_CHANGED,
        expect.any(Function),
      );

      const listener = onRendererEventMock.mock.calls[0][1];
      listener({}, 'natori');

      expect(callbackMock).toHaveBeenCalledWith('natori');
    });
  });

  it('openExternalLink sends event with payload', async () => {
    await importPreload();

    const api = (window as unknown as { gitify: TestApi }).gitify;
    api.openExternalLink('https://example.com', true);

    expect(sendMainEventMock).toHaveBeenCalledWith(EVENTS.OPEN_EXTERNAL, {
      url: 'https://example.com',
      activate: true,
    });
  });

  it('app.version returns dev in development', async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';

    await importPreload();

    const api = (window as unknown as { gitify: TestApi }).gitify;

    await expect(api.app.version()).resolves.toBe('dev');
    process.env.NODE_ENV = originalEnv;
  });

  it('app.version prefixes production version', async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    invokeMainEventMock.mockResolvedValueOnce('1.2.3');

    await importPreload();

    const api = (window as unknown as { gitify: TestApi }).gitify;

    await expect(api.app.version()).resolves.toBe('v1.2.3');
    process.env.NODE_ENV = originalEnv;
  });

  it('onSystemThemeUpdate registers listener', async () => {
    await importPreload();

    const api = (window as unknown as { gitify: TestApi }).gitify;
    const callbackMock = jest.fn();
    api.onSystemThemeUpdate(callbackMock);

    expect(onRendererEventMock).toHaveBeenCalledWith(
      EVENTS.UPDATE_THEME,
      expect.any(Function),
    );

    // Simulate event
    const listener = onRendererEventMock.mock.calls[0][1];
    listener({}, 'dark');

    expect(callbackMock).toHaveBeenCalledWith('dark');
  });

  it('raiseNativeNotification without url calls app.show', async () => {
    await importPreload();

    const api = (window as unknown as { gitify: TestApi }).gitify;
    api.app.show = jest.fn();

    const notification = api.raiseNativeNotification(
      'Title',
      'Body',
    ) as MockNotification;

    notification.triggerClick();

    expect(api.app.show).toHaveBeenCalled();
  });

  it('raiseNativeNotification with url hides app then opens link', async () => {
    await importPreload();

    const api = (window as unknown as { gitify: TestApi }).gitify;
    api.app.hide = jest.fn();
    api.openExternalLink = jest.fn();

    const notification = api.raiseNativeNotification(
      'Title',
      'Body',
      'https://x',
    ) as MockNotification;

    notification.triggerClick();

    expect(api.app.hide).toHaveBeenCalled();
    expect(api.openExternalLink).toHaveBeenCalledWith('https://x', true);
  });
});
