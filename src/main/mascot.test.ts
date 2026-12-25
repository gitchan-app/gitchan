import { EVENTS } from '../shared/events';

import type { IMascotState } from './mascot-state';

type FakeWindow = {
  options: Record<string, unknown>;
  position: [number, number];
  size: [number, number];
  visible: boolean;
  destroyed: boolean;
  ignoreMouseCalls: Array<[boolean, unknown]>;
  sent: Array<[string, ...unknown[]]>;
  handlers: Record<string, () => void>;
  webContentsHandlers: Record<string, (...args: unknown[]) => void>;
  isDestroyed: () => boolean;
  isVisible: () => boolean;
  showInactive: jest.Mock;
  hide: jest.Mock;
  destroy: jest.Mock;
  getPosition: () => [number, number];
  getSize: () => [number, number];
  setPosition: jest.Mock;
  setSize: jest.Mock;
  setIgnoreMouseEvents: jest.Mock;
  setVisibleOnAllWorkspaces: jest.Mock;
  loadFile: jest.Mock;
  on: jest.Mock;
  webContents: {
    send: jest.Mock;
    on: jest.Mock;
    openDevTools: jest.Mock;
  };
};

const createdWindows: FakeWindow[] = [];

function makeFakeWindow(options: Record<string, number | boolean>): FakeWindow {
  const win = {
    options,
    position: [options.x, options.y],
    size: [options.width, options.height],
    visible: options.show !== false,
    destroyed: false,
    ignoreMouseCalls: [],
    sent: [],
    handlers: {},
    webContentsHandlers: {},
    isDestroyed: () => win.destroyed,
    isVisible: () => win.visible,
    showInactive: jest.fn(() => {
      win.visible = true;
    }),
    hide: jest.fn(() => {
      win.visible = false;
    }),
    destroy: jest.fn(() => {
      win.destroyed = true;
    }),
    getPosition: () => win.position,
    getSize: () => win.size,
    setPosition: jest.fn((x: number, y: number) => {
      win.position = [x, y];
    }),
    setSize: jest.fn((width: number, height: number) => {
      win.size = [width, height];
    }),
    setIgnoreMouseEvents: jest.fn((ignore: boolean, opts: unknown) => {
      win.ignoreMouseCalls.push([ignore, opts]);
    }),
    setVisibleOnAllWorkspaces: jest.fn(),
    loadFile: jest.fn(),
    on: jest.fn((event: string, cb: () => void) => {
      win.handlers[event] = cb;
    }),
    webContents: {
      send: jest.fn((channel: string, ...args: unknown[]) => {
        win.sent.push([channel, ...args]);
      }),
      on: jest.fn((event: string, cb: (...args: unknown[]) => void) => {
        win.webContentsHandlers[event] = cb;
      }),
      openDevTools: jest.fn(),
    },
  } as unknown as FakeWindow;

  createdWindows.push(win);
  return win;
}

const FULL_HD = { x: 0, y: 0, width: 1440, height: 850 };
let displays: Array<{ workArea: typeof FULL_HD }> = [{ workArea: FULL_HD }];

const screenHandlers: Record<string, () => void> = {};
const appHandlers: Record<string, () => void> = {};
const appQuitMock = jest.fn();
const popupMock = jest.fn();
const handleMock = jest.fn();
const buildFromTemplateMock: jest.Mock = jest.fn(() => ({
  popup: popupMock,
}));

jest.mock('electron', () => ({
  app: {
    getPath: () => '/User/Data',
    getLocale: () => 'ko-KR',
    quit: (...a: unknown[]) => appQuitMock(...a),
    on: (event: string, cb: () => void) => {
      appHandlers[event] = cb;
    },
  },
  ipcMain: { handle: (...a: unknown[]) => handleMock(...a) },
  BrowserWindow: jest
    .fn()
    .mockImplementation((options: Record<string, number | boolean>) =>
      makeFakeWindow(options),
    ),
  Menu: { buildFromTemplate: (...a: unknown[]) => buildFromTemplateMock(...a) },
  screen: {
    getAllDisplays: () => displays,
    getPrimaryDisplay: () => displays[0],
    on: (event: string, cb: () => void) => {
      screenHandlers[event] = cb;
    },
  },
}));

const onMainEventMock = jest.fn();
const sendRendererEventMock = jest.fn();

jest.mock('./events', () => ({
  onMainEvent: (...a: unknown[]) => onMainEventMock(...a),
  sendRendererEvent: (...a: unknown[]) => sendRendererEventMock(...a),
}));

const loadMascotStateMock = jest.fn();
const saveMascotStateMock = jest.fn();
const deleteMascotStateMock = jest.fn();

jest.mock('./mascot-state', () => ({
  ...jest.requireActual('./mascot-state'),
  loadMascotState: () => loadMascotStateMock(),
  saveMascotState: (...a: unknown[]) => saveMascotStateMock(...a),
  deleteMascotState: () => deleteMascotStateMock(),
}));

let isLinuxPlatform = false;
jest.mock('../shared/platform', () => ({
  isLinux: () => isLinuxPlatform,
  isMacOS: () => !isLinuxPlatform,
  isWindows: () => false,
}));

const logWarnMock = jest.fn();
jest.mock('../shared/logger', () => ({
  logWarn: (...a: unknown[]) => logWarnMock(...a),
}));

type MascotModule = typeof import('./mascot');

type TemplateItem = {
  label?: string;
  type?: string;
  checked?: boolean;
  submenu?: TemplateItem[];
  click?: () => void;
};

describe('main/mascot', () => {
  let mascot: MascotModule;
  let persisted: IMascotState;
  let menuBuilder: {
    setMascotVisibleChecked: jest.Mock;
    setMascotModelChecked: jest.Mock;
  };
  // biome-ignore lint/suspicious/noExplicitAny: minimal Menubar stand-in
  let mb: any;

  const lastWindow = () => createdWindows.at(-1);

  const getIpcHandler = (event: string) =>
    onMainEventMock.mock.calls.find(
      ([registered]) => registered === event,
    )?.[1];

  const emit = (event: string, payload?: unknown) => {
    const handler = getIpcHandler(event);
    expect(handler).toBeDefined();
    handler(null, payload);
  };

  const sentChannels = () => lastWindow().sent.map(([channel]) => channel);

  const lastSent = (channel: string) =>
    lastWindow()
      .sent.filter(([sentChannel]) => sentChannel === channel)
      .at(-1)?.[1];

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    createdWindows.length = 0;
    isLinuxPlatform = false;
    displays = [{ workArea: { ...FULL_HD } }];
    for (const key of Object.keys(screenHandlers)) {
      delete screenHandlers[key];
    }
    for (const key of Object.keys(appHandlers)) {
      delete appHandlers[key];
    }

    persisted = {
      model: 'hiyori',
      scale: 100,
      badgeY: 60,
      windowScale: 100,
      visible: true,
      position: null,
    };
    loadMascotStateMock.mockImplementation(() => persisted);

    menuBuilder = {
      setMascotVisibleChecked: jest.fn(),
      setMascotModelChecked: jest.fn(),
    };
    mb = { showWindow: jest.fn() };

    jest.resetModules();
    mascot = require('./mascot');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('ensureOnScreen', () => {
    it('leaves an on-screen window untouched', () => {
      expect(mascot.ensureOnScreen(100, 100, 200, 450)).toEqual({
        x: 100,
        y: 100,
      });
    });

    it('pulls a window back when it falls off the right edge', () => {
      // At most `width - 40` may hang off the right side.
      expect(mascot.ensureOnScreen(5000, 100, 200, 450)).toEqual({
        x: 1400,
        y: 100,
      });
    });

    it('pulls a window back when it falls off the top left', () => {
      expect(mascot.ensureOnScreen(-5000, -5000, 200, 450)).toEqual({
        x: -160,
        y: -410,
      });
    });

    it('accepts a window that lives on a secondary display', () => {
      displays = [
        { workArea: { ...FULL_HD } },
        { workArea: { x: 1440, y: 0, width: 1920, height: 1080 } },
      ];

      expect(mascot.ensureOnScreen(2000, 200, 200, 450)).toEqual({
        x: 2000,
        y: 200,
      });
    });
  });

  describe('createMascotWindow', () => {
    it('places the window bottom-right of the primary work area by default', () => {
      mascot.createMascotWindow();

      expect(lastWindow().options).toEqual(
        expect.objectContaining({
          width: 200,
          height: 450,
          x: 1440 - 200 - 20,
          y: 850 - 450 - 20,
          show: true,
          transparent: true,
          frame: false,
          alwaysOnTop: true,
          skipTaskbar: true,
          resizable: false,
          hasShadow: false,
        }),
      );
    });

    it('honours the persisted position and window scale', () => {
      persisted.position = { x: 300, y: 120 };
      persisted.windowScale = 150;

      mascot.createMascotWindow();

      expect(lastWindow().options).toEqual(
        expect.objectContaining({ x: 300, y: 120, width: 300, height: 675 }),
      );
    });

    it('clamps a persisted position that is no longer on any display', () => {
      persisted.position = { x: 9000, y: 9000 };

      mascot.createMascotWindow();

      expect(lastWindow().options).toEqual(
        expect.objectContaining({ x: 1400, y: 810 }),
      );
    });

    it('starts hidden when the persisted state says so', () => {
      persisted.visible = false;
      mascot.createMascotWindow();
      expect(lastWindow().options.show).toBe(false);
    });

    it('sends the full init payload on did-finish-load', () => {
      persisted.model = 'mao';
      persisted.scale = 120;
      persisted.badgeY = 90;

      mascot.createMascotWindow();
      lastWindow().webContentsHandlers['did-finish-load']();

      expect(lastSent(EVENTS.MASCOT_WIN_INIT)).toEqual({
        model: 'mao',
        scale: 120,
        badgeY: 90,
        windowScale: 100,
        visible: true,
        width: 200,
        height: 450,
        badgeCount: 0,
        locale: 'ko-KR',
        lowPower: false,
        renderAllowed: true,
        clickThrough: true,
      });
    });
  });

  describe('tray menu sync', () => {
    it('syncs the tray menu with the persisted state', () => {
      persisted.visible = false;
      persisted.model = 'mao';

      mascot.setupMascotEvents(mb, menuBuilder as never);

      expect(menuBuilder.setMascotVisibleChecked).toHaveBeenCalledWith(false);
      expect(menuBuilder.setMascotModelChecked).toHaveBeenCalledWith('mao');
    });

    it('registers the IPC handlers only once but keeps the menu refs fresh', () => {
      mascot.setupMascotEvents(mb, menuBuilder as never);
      const registered = onMainEventMock.mock.calls.length;

      const otherMenuBuilder = {
        setMascotVisibleChecked: jest.fn(),
        setMascotModelChecked: jest.fn(),
      };
      mascot.setupMascotEvents(mb, otherMenuBuilder as never);

      expect(onMainEventMock.mock.calls.length).toBe(registered);
      expect(
        onMainEventMock.mock.calls.filter(
          ([event]) => event === EVENTS.MASCOT_SET_VISIBLE,
        ),
      ).toHaveLength(1);

      // The newest menu builder still receives updates.
      expect(otherMenuBuilder.setMascotVisibleChecked).toHaveBeenCalledWith(
        true,
      );
      expect(otherMenuBuilder.setMascotModelChecked).toHaveBeenCalledWith(
        'hiyori',
      );
    });
  });

  describe('setupMascotEvents', () => {
    beforeEach(() => {
      mascot.setupMascotEvents(mb, menuBuilder as never);
      mascot.createMascotWindow();
    });

    it('re-sends init when the mascot page reports ready', () => {
      emit(EVENTS.MASCOT_WIN_READY);
      expect(sentChannels()).toContain(EVENTS.MASCOT_WIN_INIT);
    });

    it('forwards notifications to the mascot window', () => {
      emit(EVENTS.MASCOT_NEW_NOTIFICATION, { type: 'mention', message: 'hi' });
      expect(lastSent(EVENTS.MASCOT_WIN_NOTIFY)).toEqual({
        type: 'mention',
        message: 'hi',
      });
    });

    it('does not forward notifications while the mascot is hidden', () => {
      emit(EVENTS.MASCOT_SET_VISIBLE, false);
      emit(EVENTS.MASCOT_NEW_NOTIFICATION, { type: 'mention', message: 'hi' });

      expect(sentChannels()).not.toContain(EVENTS.MASCOT_WIN_NOTIFY);
    });

    it('opens the main window on double click', () => {
      emit(EVENTS.MASCOT_WIN_OPEN_APP);
      expect(mb.showWindow).toHaveBeenCalled();
    });

    describe('drag', () => {
      it('moves the window relative to the drag start position', () => {
        emit(EVENTS.MASCOT_WIN_DRAG_START);
        emit(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx: -100, dy: -50 });

        expect(lastWindow().position).toEqual([1120, 330]);
      });

      it('clamps the drag so the window stays partly on screen', () => {
        emit(EVENTS.MASCOT_WIN_DRAG_START);
        emit(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx: 5000, dy: 5000 });

        expect(lastWindow().position).toEqual([1400, 810]);
      });

      it('persists the position after the debounce window', () => {
        emit(EVENTS.MASCOT_WIN_DRAG_START);
        emit(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx: -100, dy: -50 });
        emit(EVENTS.MASCOT_WIN_DRAG_END);

        expect(saveMascotStateMock).not.toHaveBeenCalled();
        jest.advanceTimersByTime(300);
        expect(saveMascotStateMock).toHaveBeenCalledWith(
          expect.objectContaining({ position: { x: 1120, y: 330 } }),
        );
      });

      it('never makes the window click-through mid-drag', () => {
        emit(EVENTS.MASCOT_WIN_SET_IGNORE_MOUSE, true);
        expect(lastWindow().ignoreMouseCalls).toEqual([
          [true, { forward: true }],
        ]);

        emit(EVENTS.MASCOT_WIN_DRAG_START);
        expect(lastWindow().ignoreMouseCalls.at(-1)).toEqual([
          false,
          { forward: true },
        ]);

        // Still requested, so it is restored once the drag finishes.
        emit(EVENTS.MASCOT_WIN_DRAG_END);
        expect(lastWindow().ignoreMouseCalls.at(-1)).toEqual([
          true,
          { forward: true },
        ]);
      });
    });

    describe('click-through', () => {
      it('only forwards the value when it actually changes', () => {
        emit(EVENTS.MASCOT_WIN_SET_IGNORE_MOUSE, true);
        emit(EVENTS.MASCOT_WIN_SET_IGNORE_MOUSE, true);
        emit(EVENTS.MASCOT_WIN_SET_IGNORE_MOUSE, false);

        expect(lastWindow().ignoreMouseCalls).toEqual([
          [true, { forward: true }],
          [false, { forward: true }],
        ]);
      });

      it('never touches ignore-mouse events on Linux', () => {
        isLinuxPlatform = true;
        jest.resetModules();
        const linuxMascot = require('./mascot') as MascotModule;
        linuxMascot.setupMascotEvents(mb, menuBuilder as never);
        linuxMascot.createMascotWindow();

        const handler = onMainEventMock.mock.calls
          .filter(([event]) => event === EVENTS.MASCOT_WIN_SET_IGNORE_MOUSE)
          .at(-1)[1];
        handler(null, true);

        expect(lastWindow().setIgnoreMouseEvents).not.toHaveBeenCalled();
        expect(lastWindow().ignoreMouseCalls).toEqual([]);
      });

      it('tells the page that click-through is unavailable on Linux', () => {
        isLinuxPlatform = true;
        jest.resetModules();
        const linuxMascot = require('./mascot') as MascotModule;
        linuxMascot.createMascotWindow();
        lastWindow().webContentsHandlers['did-finish-load']();

        expect(lastSent(EVENTS.MASCOT_WIN_INIT)).toEqual(
          expect.objectContaining({ clickThrough: false }),
        );
      });

      it('warns instead of throwing when the platform refuses', () => {
        lastWindow().setIgnoreMouseEvents.mockImplementation(() => {
          throw new Error('unsupported');
        });

        expect(() =>
          emit(EVENTS.MASCOT_WIN_SET_IGNORE_MOUSE, true),
        ).not.toThrow();
        expect(logWarnMock).toHaveBeenCalledWith(
          'mascot:applyIgnoreMouse',
          expect.stringContaining('unsupported'),
        );
      });
    });

    describe('model handling', () => {
      it('changes the model and keeps the tray radio in sync', () => {
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'wanko');

        expect(lastSent(EVENTS.MASCOT_WIN_SET_MODEL)).toBe('wanko');
        expect(menuBuilder.setMascotModelChecked).toHaveBeenCalledWith('wanko');
      });

      it('is a no-op for the model that is already showing', () => {
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'hiyori');
        expect(sentChannels()).not.toContain(EVENTS.MASCOT_WIN_SET_MODEL);
      });

      it('ignores and warns about unknown models', () => {
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'godzilla');

        expect(sentChannels()).not.toContain(EVENTS.MASCOT_WIN_SET_MODEL);
        expect(logWarnMock).toHaveBeenCalledWith(
          'mascot:setMascotModel',
          expect.stringContaining('godzilla'),
        );
      });

      it('falls back to the default model when a load fails', () => {
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'mark');
        emit(EVENTS.MASCOT_WIN_MODEL_LOADED, { modelId: 'mark', ok: false });

        expect(lastSent(EVENTS.MASCOT_WIN_SET_MODEL)).toBe('hiyori');
        expect(sendRendererEventMock).toHaveBeenCalledWith(
          mb,
          EVENTS.MASCOT_MODEL_CHANGED,
          'hiyori',
        );
      });

      it('does not loop when the default model itself fails', () => {
        emit(EVENTS.MASCOT_WIN_MODEL_LOADED, { modelId: 'hiyori', ok: false });

        expect(sentChannels()).not.toContain(EVENTS.MASCOT_WIN_SET_MODEL);
        expect(logWarnMock).toHaveBeenCalledWith(
          'mascot:modelLoaded',
          expect.stringContaining('hiyori'),
        );
      });

      it('retries a model whose previous load failed', () => {
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'wanko');
        emit(EVENTS.MASCOT_WIN_MODEL_LOADED, { modelId: 'wanko', ok: false });
        // The fallback moved main back to the default model.
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'wanko');
        emit(EVENTS.MASCOT_WIN_MODEL_LOADED, { modelId: 'wanko', ok: false });

        // Same model requested again: still re-sent, because it never loaded.
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'wanko');

        expect(lastSent(EVENTS.MASCOT_WIN_SET_MODEL)).toBe('wanko');
      });

      it('stops retrying once the model loads successfully', () => {
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'wanko');
        emit(EVENTS.MASCOT_WIN_MODEL_LOADED, { modelId: 'wanko', ok: false });
        emit(EVENTS.MASCOT_WIN_MODEL_LOADED, { modelId: 'hiyori', ok: true });

        const before = lastWindow().sent.length;
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'hiyori');

        expect(lastWindow().sent).toHaveLength(before);
      });

      it('does nothing when a load succeeds', () => {
        emit(EVENTS.MASCOT_WIN_MODEL_LOADED, { modelId: 'mark', ok: true });
        expect(logWarnMock).not.toHaveBeenCalled();
      });
    });

    describe('visibility', () => {
      it('hides the window and notifies nothing by default', () => {
        emit(EVENTS.MASCOT_SET_VISIBLE, false);

        expect(lastWindow().hide).toHaveBeenCalled();
        expect(sendRendererEventMock).not.toHaveBeenCalled();
      });

      it('shows the window again without stealing focus', () => {
        emit(EVENTS.MASCOT_SET_VISIBLE, false);
        emit(EVENTS.MASCOT_SET_VISIBLE, true);

        expect(lastWindow().showInactive).toHaveBeenCalled();
      });

      it('recreates the window when shown after it was closed', () => {
        lastWindow().handlers.closed();
        expect(mascot.getMascotWindow()).toBeNull();

        mascot.setMascotVisible(true);

        expect(createdWindows).toHaveLength(2);
        expect(mascot.getMascotWindow()).not.toBeNull();
        expect(lastWindow().options.show).toBe(true);
      });

      it('recreates the window at most once when the renderer crashes', () => {
        lastWindow().webContentsHandlers['render-process-gone'](null, {
          reason: 'crashed',
        });

        expect(createdWindows).toHaveLength(2);
        expect(logWarnMock).toHaveBeenCalledWith(
          'mascot:renderProcessGone',
          expect.stringContaining('crashed'),
        );

        lastWindow().webContentsHandlers['render-process-gone'](null, {
          reason: 'crashed',
        });

        expect(createdWindows).toHaveLength(2);
      });

      it('notifies the renderer when asked to', () => {
        mascot.setMascotVisible(false, { notifyRenderer: true });

        expect(sendRendererEventMock).toHaveBeenCalledWith(
          mb,
          EVENTS.MASCOT_VISIBILITY_CHANGED,
          false,
        );
      });

      it('does not re-notify when the value is unchanged', () => {
        mascot.setMascotVisible(true, { notifyRenderer: true });
        expect(sendRendererEventMock).not.toHaveBeenCalled();
      });
    });

    describe('scale, badge Y and window scale', () => {
      it('clamps and forwards the model scale', () => {
        emit(EVENTS.MASCOT_SET_SCALE, 9999);
        expect(lastSent(EVENTS.MASCOT_WIN_SET_SCALE)).toBe(150);
      });

      it('clamps and forwards the badge offset', () => {
        emit(EVENTS.MASCOT_SET_BADGE_Y, 0);
        expect(lastSent(EVENTS.MASCOT_WIN_SET_BADGE_Y)).toBe(20);
      });

      it('resizes around the bottom-right corner', () => {
        emit(EVENTS.MASCOT_SET_WINDOW_SCALE, 50);

        // 1220,380 + 200x450 -> bottom-right stays at 1420,830.
        expect(lastWindow().size).toEqual([100, 225]);
        expect(lastWindow().position).toEqual([1320, 605]);
        expect(lastSent(EVENTS.MASCOT_WIN_RESIZE)).toEqual({
          width: 100,
          height: 225,
          scale: 50,
        });
      });

      it('ignores a window scale that did not change', () => {
        emit(EVENTS.MASCOT_SET_WINDOW_SCALE, 100);
        expect(sentChannels()).not.toContain(EVENTS.MASCOT_WIN_RESIZE);
      });
    });

    describe('badge count', () => {
      it('forwards positive counts', () => {
        mascot.setMascotBadgeCount(7);
        expect(lastSent(EVENTS.MASCOT_WIN_SET_BADGE_COUNT)).toBe(7);
      });

      it('treats negative counts as hidden', () => {
        mascot.setMascotBadgeCount(5);
        mascot.setMascotBadgeCount(-1);
        expect(lastSent(EVENTS.MASCOT_WIN_SET_BADGE_COUNT)).toBe(0);
      });

      it('only sends on change', () => {
        mascot.setMascotBadgeCount(3);
        mascot.setMascotBadgeCount(3);

        expect(
          lastWindow().sent.filter(
            ([channel]) => channel === EVENTS.MASCOT_WIN_SET_BADGE_COUNT,
          ),
        ).toHaveLength(1);
      });

      it('is reflected in the init payload', () => {
        mascot.setMascotBadgeCount(4);
        emit(EVENTS.MASCOT_WIN_READY);

        expect(lastSent(EVENTS.MASCOT_WIN_INIT)).toEqual(
          expect.objectContaining({ badgeCount: 4 }),
        );
      });
    });

    describe('sync settings', () => {
      it('applies every setting at once', () => {
        emit(EVENTS.MASCOT_SYNC_SETTINGS, {
          model: 'mao',
          scale: 130,
          badgeY: 120,
          windowScale: 150,
          visible: false,
        });

        expect(lastSent(EVENTS.MASCOT_WIN_SET_MODEL)).toBe('mao');
        expect(lastSent(EVENTS.MASCOT_WIN_SET_SCALE)).toBe(130);
        expect(lastSent(EVENTS.MASCOT_WIN_SET_BADGE_Y)).toBe(120);
        expect(lastSent(EVENTS.MASCOT_WIN_RESIZE)).toEqual({
          width: 300,
          height: 675,
          scale: 150,
        });
        expect(lastWindow().hide).toHaveBeenCalled();
      });

      it('re-announces the model main actually ended up with', () => {
        // The renderer still believes in a model main refused (it was removed,
        // or a failed load already moved main to the default one).
        emit(EVENTS.MASCOT_SYNC_SETTINGS, {
          model: 'godzilla',
          scale: 100,
          badgeY: 60,
          windowScale: 100,
          visible: true,
        });

        expect(sendRendererEventMock).toHaveBeenCalledWith(
          mb,
          EVENTS.MASCOT_MODEL_CHANGED,
          'hiyori',
        );
      });

      it('is a no-op when nothing changed', () => {
        emit(EVENTS.MASCOT_SYNC_SETTINGS, {
          model: 'hiyori',
          scale: 100,
          badgeY: 60,
          windowScale: 100,
          visible: true,
        });

        expect(lastWindow().sent).toHaveLength(0);
        expect(lastWindow().hide).not.toHaveBeenCalled();
        expect(lastWindow().showInactive).not.toHaveBeenCalled();
      });
    });

    describe('position', () => {
      it('resets to the bottom-right of the primary work area', () => {
        emit(EVENTS.MASCOT_WIN_DRAG_START);
        emit(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx: -500, dy: -300 });
        emit(EVENTS.MASCOT_RESET_POSITION);

        expect(lastWindow().position).toEqual([1220, 380]);
      });

      it('persists "no position" so the default is recomputed later', () => {
        emit(EVENTS.MASCOT_WIN_DRAG_START);
        emit(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx: -500, dy: -300 });
        emit(EVENTS.MASCOT_RESET_POSITION);
        jest.advanceTimersByTime(300);

        expect(saveMascotStateMock).toHaveBeenLastCalledWith(
          expect.objectContaining({ position: null }),
        );
      });

      it('re-places a default-positioned window when it is resized', () => {
        emit(EVENTS.MASCOT_SET_WINDOW_SCALE, 150);
        jest.advanceTimersByTime(300);

        // Bottom-right of the work area for the *new* size, not an anchor.
        expect(lastWindow().position).toEqual([1120, 155]);
        expect(saveMascotStateMock).toHaveBeenLastCalledWith(
          expect.objectContaining({ position: null }),
        );
      });

      it('re-validates the position when a display is removed', () => {
        displays = [{ workArea: { x: 0, y: 0, width: 800, height: 600 } }];
        screenHandlers['display-removed']();

        expect(lastWindow().position).toEqual([760, 380]);
      });

      it('re-validates the position when display metrics change', () => {
        expect(screenHandlers['display-metrics-changed']).toBeDefined();
        displays = [{ workArea: { x: 0, y: 0, width: 800, height: 600 } }];
        screenHandlers['display-metrics-changed']();

        expect(lastWindow().position).toEqual([760, 380]);
      });
    });

    describe('context menu', () => {
      const openMenu = (): TemplateItem[] => {
        emit(EVENTS.MASCOT_WIN_CONTEXT_MENU);
        return buildFromTemplateMock.mock.calls.at(
          -1,
        )[0] as unknown as TemplateItem[];
      };

      it('pops up over the mascot window', () => {
        openMenu();
        expect(popupMock).toHaveBeenCalledWith({ window: lastWindow() });
      });

      it('contains the expected entries in order', () => {
        const template = openMenu();

        expect(template.map((item) => item.label ?? `--${item.type}`)).toEqual([
          'Play reaction',
          '--separator',
          'Open GitChan',
          '--separator',
          'Character',
          'Reset position',
          '--separator',
          'Hide mascot',
          '--separator',
          'Quit GitChan',
        ]);
      });

      it('plays a random reaction motion in the mascot window', () => {
        openMenu()
          .find((item) => item.label === 'Play reaction')
          .click();

        expect(lastSent(EVENTS.MASCOT_WIN_PLAY_MOTION)).toBe('random');
      });

      it('marks the current character as checked', () => {
        const submenu = openMenu().find(
          (item) => item.label === 'Character',
        ).submenu;

        expect(submenu.map((item) => item.label)).toEqual([
          'Hiyori',
          'Haru',
          'Mao',
          'Mark',
          'Rice',
          'Wanko',
          'Sprout',
          'Ember',
          'Mochi',
          'Bolt',
          'Orbit',
          'Cloud',
          'Puddle',
          'Nibble',
          'Wink',
          'Hoot',
          'Patch',
          'Maple',
          'Shelly',
          'Comet',
          'Bramble',
          'Aria',
          'Biscuit',
          'Bori',
          'Byte',
          'Coral',
          'Dot',
          'Fluffle',
          'Fold',
          'Frost',
          'Iorika',
          'Kitsu',
          'Kopina',
          'Luabel',
          'Lumi',
          'Mira',
          'Momo',
          'Nanose',
          'Nari',
          'Nerio',
          'Nova',
          'Nugget',
          'Penny',
          'Pixelin',
          'Prismlin',
          'Rook',
          'Ryu',
          'Seiron',
          'Stella',
          'Sunny',
          'Tofu',
          'Vesper',
          'Vexa',
          'Violne',
          'Yuzu',
        ]);
        expect(submenu.every((item) => item.type === 'radio')).toBe(true);
        expect(submenu.find((item) => item.checked).label).toBe('Hiyori');
      });

      it('changes the character and notifies the renderer', () => {
        openMenu()
          .find((item) => item.label === 'Character')
          .submenu.find((item) => item.label === 'Mao')
          .click();

        expect(lastSent(EVENTS.MASCOT_WIN_SET_MODEL)).toBe('mao');
        expect(sendRendererEventMock).toHaveBeenCalledWith(
          mb,
          EVENTS.MASCOT_MODEL_CHANGED,
          'mao',
        );
      });

      it('hides the mascot and notifies the renderer', () => {
        openMenu()
          .find((item) => item.label === 'Hide mascot')
          .click();

        expect(lastWindow().hide).toHaveBeenCalled();
        expect(sendRendererEventMock).toHaveBeenCalledWith(
          mb,
          EVENTS.MASCOT_VISIBILITY_CHANGED,
          false,
        );
      });

      it('opens the main window and quits the app', () => {
        const template = openMenu();

        template.find((item) => item.label === 'Open GitChan').click();
        expect(mb.showWindow).toHaveBeenCalled();

        template.find((item) => item.label === 'Quit GitChan').click();
        expect(appQuitMock).toHaveBeenCalled();
      });
    });

    describe('right click on the mascot', () => {
      const motionsSent = () =>
        lastWindow().sent.filter(
          ([channel]) => channel === EVENTS.MASCOT_WIN_PLAY_MOTION,
        );

      it('plays the right click reaction first, then opens the menu', () => {
        emit(EVENTS.MASCOT_WIN_CONTEXT_MENU, { react: true });

        expect(motionsSent()).toEqual([
          [EVENTS.MASCOT_WIN_PLAY_MOTION, 'rightClick'],
        ]);
        expect(popupMock).not.toHaveBeenCalled();

        jest.advanceTimersByTime(mascot.MASCOT_CONTEXT_MENU_DELAY_MS - 1);
        expect(popupMock).not.toHaveBeenCalled();

        jest.advanceTimersByTime(1);
        expect(popupMock).toHaveBeenCalledTimes(1);
        expect(popupMock).toHaveBeenCalledWith({ window: lastWindow() });
      });

      it('keeps the menu delay short enough to feel immediate', () => {
        expect(mascot.MASCOT_CONTEXT_MENU_DELAY_MS).toBeGreaterThanOrEqual(150);
        expect(mascot.MASCOT_CONTEXT_MENU_DELAY_MS).toBeLessThanOrEqual(250);
      });

      it('opens the menu right away without a reaction off the artwork', () => {
        emit(EVENTS.MASCOT_WIN_CONTEXT_MENU, { react: false });

        expect(popupMock).toHaveBeenCalledTimes(1);
        expect(motionsSent()).toEqual([]);
      });

      it('opens a single menu for a quick double right click', () => {
        emit(EVENTS.MASCOT_WIN_CONTEXT_MENU, { react: true });
        emit(EVENTS.MASCOT_WIN_CONTEXT_MENU, { react: true });
        jest.advanceTimersByTime(mascot.MASCOT_CONTEXT_MENU_DELAY_MS);

        expect(motionsSent()).toHaveLength(2);
        expect(popupMock).toHaveBeenCalledTimes(1);
      });

      it('skips the menu when the window is gone before the delay ends', () => {
        emit(EVENTS.MASCOT_WIN_CONTEXT_MENU, { react: true });
        lastWindow().destroyed = true;
        jest.advanceTimersByTime(mascot.MASCOT_CONTEXT_MENU_DELAY_MS);

        expect(popupMock).not.toHaveBeenCalled();
      });
    });

    describe('resetMascotState', () => {
      it('restores the defaults, forgets the file and re-applies them', () => {
        emit(EVENTS.MASCOT_CHANGE_MODEL, 'mao');
        emit(EVENTS.MASCOT_SET_SCALE, 130);
        emit(EVENTS.MASCOT_SET_BADGE_Y, 120);
        emit(EVENTS.MASCOT_SET_WINDOW_SCALE, 150);
        emit(EVENTS.MASCOT_SET_VISIBLE, false);

        mascot.resetMascotState();

        expect(deleteMascotStateMock).toHaveBeenCalled();
        expect(mascot.getMascotState()).toEqual({
          model: 'hiyori',
          scale: 100,
          badgeY: 60,
          windowScale: 100,
          visible: true,
          position: null,
        });

        expect(lastSent(EVENTS.MASCOT_WIN_SET_MODEL)).toBe('hiyori');
        expect(lastSent(EVENTS.MASCOT_WIN_SET_SCALE)).toBe(100);
        expect(lastSent(EVENTS.MASCOT_WIN_SET_BADGE_Y)).toBe(60);
        expect(lastSent(EVENTS.MASCOT_WIN_RESIZE)).toEqual({
          width: 200,
          height: 450,
          scale: 100,
        });
        expect(lastWindow().size).toEqual([200, 450]);
        expect(lastWindow().position).toEqual([1220, 380]);
        expect(lastWindow().showInactive).toHaveBeenCalled();
        expect(menuBuilder.setMascotVisibleChecked).toHaveBeenLastCalledWith(
          true,
        );
        expect(menuBuilder.setMascotModelChecked).toHaveBeenLastCalledWith(
          'hiyori',
        );
      });

      it('drops the pending debounced write', () => {
        emit(EVENTS.MASCOT_SET_SCALE, 130);
        mascot.resetMascotState();
        jest.advanceTimersByTime(300);

        expect(saveMascotStateMock).not.toHaveBeenCalled();
      });

      it('survives a missing window', () => {
        lastWindow().handlers.closed();

        expect(() => mascot.resetMascotState()).not.toThrow();
        expect(deleteMascotStateMock).toHaveBeenCalled();
      });
    });

    describe('persistence lifecycle', () => {
      it('flushes pending writes on before-quit', () => {
        emit(EVENTS.MASCOT_SET_SCALE, 120);
        expect(saveMascotStateMock).not.toHaveBeenCalled();

        appHandlers['before-quit']();

        expect(saveMascotStateMock).toHaveBeenCalledWith(
          expect.objectContaining({ scale: 120 }),
        );
      });

      it('debounces repeated writes into a single save', () => {
        emit(EVENTS.MASCOT_WIN_DRAG_START);
        emit(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx: -10, dy: -10 });
        emit(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx: -20, dy: -20 });
        emit(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx: -30, dy: -30 });
        jest.advanceTimersByTime(300);

        expect(saveMascotStateMock).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('window-less safety', () => {
    it('ignores mascot operations before the window exists', () => {
      mascot.setupMascotEvents(mb, menuBuilder as never);

      expect(() => {
        emit(EVENTS.MASCOT_SET_WINDOW_SCALE, 150);
        emit(EVENTS.MASCOT_RESET_POSITION);
        emit(EVENTS.MASCOT_WIN_DRAG_START);
        emit(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx: 1, dy: 1 });
        emit(EVENTS.MASCOT_WIN_SET_IGNORE_MOUSE, true);
        emit(EVENTS.MASCOT_WIN_CONTEXT_MENU);
        mascot.setMascotBadgeCount(3);
      }).not.toThrow();

      expect(popupMock).not.toHaveBeenCalled();
      expect(mascot.getMascotWindow()).toBeNull();
    });
  });
});
