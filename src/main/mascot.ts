import path from 'node:path';

import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
  powerMonitor,
  screen,
} from 'electron';
import type { Menubar } from 'menubar';

import {
  APPLICATION,
  DEFAULT_MASCOT_MODEL,
  MASCOT_MODELS,
} from '../shared/constants';
import {
  EVENTS,
  type IMascotContextMenu,
  type IMascotDrag,
  type IMascotInit,
  type IMascotModelLoaded,
  type IMascotNotification,
  type IMascotSettings,
} from '../shared/events';
import { logWarn } from '../shared/logger';
import { isLinux } from '../shared/platform';

import { onMainEvent, sendRendererEvent } from './events';
import type { MascotMotionKind } from './mascot-motion';
import {
  clampMascotBadgeY,
  clampMascotScale,
  clampMascotWindowScale,
  defaultMascotState,
  deleteMascotState,
  type IMascotPosition,
  type IMascotState,
  isMascotModelId,
  loadMascotState,
  saveMascotState,
} from './mascot-state';
import type MenuBuilder from './menu';

declare const __GITCHAN_EDITION__: 'personal' | 'company';
const vrmAssets =
  __GITCHAN_EDITION__ === 'personal'
    ? (require('./mascot-vrm-assets') as typeof import('./mascot-vrm-assets'))
    : null;
let suspended = false;
let locked = false;

const BASE_MASCOT_WIDTH = 200;
const BASE_MASCOT_HEIGHT = 450;

/** Margin from the work area edges used when placing the mascot by default. */
const SCREEN_EDGE_MARGIN = 20;

/** How much of the window must always remain inside a display work area. */
const MIN_VISIBLE_PX = 40;

/** Position writes are debounced so dragging does not hammer the disk. */
const SAVE_DEBOUNCE_MS = 300;

/**
 * Delay between the right click reaction and the native context menu. The
 * menu opens at the pointer, on top of the mascot, so the reaction gets a
 * moment to start where it can be seen before the menu covers part of it.
 */
export const MASCOT_CONTEXT_MENU_DELAY_MS = 180;

interface IMascotChangeOptions {
  /** Notify the main window so the Settings UI stays in sync. */
  notifyRenderer?: boolean;
}

let mascotWindow: BrowserWindow | null = null;
let menubarRef: Menubar | null = null;
let menuBuilderRef: MenuBuilder | null = null;

let state: IMascotState | null = null;
let badgeCount = 0;

let dragStartPosition: IMascotPosition | null = null;
let isDragging = false;

/** Last value requested by the mascot page, and the value actually applied. */
let ignoreMouseRequested = false;
let ignoreMouseApplied = false;

/**
 * Model whose most recent load failed in the mascot page. Re-selecting it must
 * not be treated as a no-op, otherwise a transient failure is unrecoverable.
 */
let lastFailedModelId: string | null = null;

/** The window is recreated at most once per crash to avoid a respawn loop. */
let hasRecoveredFromCrash = false;

/** IPC handlers are registered exactly once per process. */
let hasRegisteredEvents = false;

let saveTimer: NodeJS.Timeout | null = null;

let contextMenuTimer: NodeJS.Timeout | null = null;

/**
 * The persisted state, lazily loaded so that `app.getPath` is only touched
 * after the app is ready.
 */
export function getMascotState(): IMascotState {
  if (!state) {
    state = loadMascotState();
  }

  return state;
}

function scheduleSave(): void {
  if (saveTimer) {
    clearTimeout(saveTimer);
  }

  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveMascotState(getMascotState());
  }, SAVE_DEBOUNCE_MS);
}

/** Write any pending state change immediately (used on quit). */
export function flushMascotState(): void {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }

  if (state) {
    saveMascotState(state);
  }
}

function getWindowSize(windowScale: number): { width: number; height: number } {
  return {
    width: Math.round(BASE_MASCOT_WIDTH * (windowScale / 100)),
    height: Math.round(BASE_MASCOT_HEIGHT * (windowScale / 100)),
  };
}

/**
 * Keep at least {@link MIN_VISIBLE_PX} of the window inside the union of all
 * display work areas. Returns the original coordinates when already visible.
 */
export function ensureOnScreen(
  x: number,
  y: number,
  width: number,
  height: number,
): IMascotPosition {
  const displays = screen.getAllDisplays();

  if (!displays || displays.length === 0) {
    return { x: Math.round(x), y: Math.round(y) };
  }

  const minVisible = Math.min(MIN_VISIBLE_PX, width, height);

  const measure = (workArea: Electron.Rectangle) => {
    const overlapX =
      Math.min(x + width, workArea.x + workArea.width) -
      Math.max(x, workArea.x);
    const overlapY =
      Math.min(y + height, workArea.y + workArea.height) -
      Math.max(y, workArea.y);

    return {
      workArea,
      overlapX,
      overlapY,
      area: Math.max(0, overlapX) * Math.max(0, overlapY),
    };
  };

  let best = measure(displays[0].workArea);

  for (const display of displays.slice(1)) {
    const candidate = measure(display.workArea);

    if (candidate.area > best.area) {
      best = candidate;
    }
  }

  if (best.overlapX >= minVisible && best.overlapY >= minVisible) {
    return { x: Math.round(x), y: Math.round(y) };
  }

  const { workArea } = best;
  const minX = workArea.x + minVisible - width;
  const maxX = workArea.x + workArea.width - minVisible;
  const minY = workArea.y + minVisible - height;
  const maxY = workArea.y + workArea.height - minVisible;

  return {
    x: Math.round(Math.max(minX, Math.min(x, maxX))),
    y: Math.round(Math.max(minY, Math.min(y, maxY))),
  };
}

/** Bottom-right of the primary display work area. */
function getDefaultPosition(width: number, height: number): IMascotPosition {
  const { workArea } = screen.getPrimaryDisplay();

  return {
    x: workArea.x + workArea.width - width - SCREEN_EDGE_MARGIN,
    y: workArea.y + workArea.height - height - SCREEN_EDGE_MARGIN,
  };
}

export function getMascotWindow(): BrowserWindow | null {
  return mascotWindow;
}

export function sendToMascot(channel: string, ...args: unknown[]): void {
  if (mascotWindow && !mascotWindow.isDestroyed()) {
    mascotWindow.webContents.send(channel, ...args);
  }
}

/** Ask the mascot page to play a reaction motion. */
export function playMascotMotion(kind: MascotMotionKind): void {
  sendToMascot(EVENTS.MASCOT_WIN_PLAY_MOTION, kind);
}

function canRender(): boolean {
  return Boolean(
    mascotWindow?.isVisible() &&
      !mascotWindow.isMinimized?.() &&
      !suspended &&
      !locked,
  );
}

function updateRenderAllowed(): void {
  sendToMascot(EVENTS.MASCOT_WIN_RENDER_ALLOWED, canRender());
}

function sendInit(): void {
  if (!mascotWindow || mascotWindow.isDestroyed()) {
    return;
  }

  const current = getMascotState();
  const { width, height } = getWindowSize(current.windowScale);

  const trial = vrmAssets?.trialManifest();
  const init: IMascotInit = {
    model: current.model,
    scale: current.scale,
    badgeY: current.badgeY,
    windowScale: current.windowScale,
    visible: current.visible,
    width,
    height,
    badgeCount,
    ...(vrmAssets && {
      lowPower: current.lowPower === true,
      renderAllowed: canRender(),
      ...(trial && { trial }),
    }),
    locale: app.getLocale(),
    // Linux cannot forward mouse moves through an ignoring window, so the page
    // must never ask for click-through there.
    clickThrough: !isLinux(),
  };

  sendToMascot(EVENTS.MASCOT_WIN_INIT, init);
}

export function createMascotWindow(): BrowserWindow {
  const current = getMascotState();
  const { width, height } = getWindowSize(current.windowScale);
  const isDefaultPosition = current.position === null;
  const desired = current.position ?? getDefaultPosition(width, height);
  const position = ensureOnScreen(desired.x, desired.y, width, height);

  if (!isDefaultPosition) {
    // `null` keeps meaning "recompute the default", so only an explicit
    // position is ever written back.
    current.position = position;
  }

  mascotWindow = new BrowserWindow({
    width,
    height,
    x: position.x,
    y: position.y,
    show: current.visible,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'mascot-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (vrmAssets) {
    mascotWindow.on('show', updateRenderAllowed);
    mascotWindow.on('hide', updateRenderAllowed);
    mascotWindow.on('minimize', updateRenderAllowed);
    mascotWindow.on('restore', updateRenderAllowed);
  }
  mascotWindow.loadFile(path.join(__dirname, 'mascot.html'));

  if (process.env.NODE_ENV === 'development') {
    mascotWindow.webContents.openDevTools({ mode: 'detach' });
  }

  // The mascot page owns click-through: it starts fully interactive and flips
  // to ignore-mouse once it knows where the model actually is.
  ignoreMouseRequested = false;
  ignoreMouseApplied = false;

  mascotWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // Send the full state on load *and* on the page's own ready signal so the
  // handshake cannot be missed in either ordering.
  mascotWindow.webContents.on('did-finish-load', () => sendInit());

  // A crashed renderer leaves an empty always-on-top window behind, so bring
  // the mascot back once. The guard stops a crash loop from respawning forever.
  mascotWindow.webContents.on('render-process-gone', (_event, details) => {
    logWarn(
      'mascot:renderProcessGone',
      `Mascot renderer gone (${details?.reason ?? 'unknown'})`,
    );

    if (hasRecoveredFromCrash) {
      return;
    }

    hasRecoveredFromCrash = true;

    const crashed = mascotWindow;
    mascotWindow = null;

    if (crashed && !crashed.isDestroyed()) {
      crashed.destroy();
    }

    createMascotWindow();
  });

  mascotWindow.on('closed', () => {
    mascotWindow = null;
  });

  return mascotWindow;
}

function applyIgnoreMouse(): void {
  // `setIgnoreMouseEvents(_, { forward: true })` is macOS/Windows only. On
  // Linux an ignoring window never receives mouse moves again, so it could
  // never turn click-through back off: stay interactive instead.
  if (isLinux()) {
    return;
  }

  if (!mascotWindow || mascotWindow.isDestroyed()) {
    return;
  }

  // Never swallow mouse events mid-drag, otherwise the drag is lost.
  const target = ignoreMouseRequested && !isDragging;

  if (target === ignoreMouseApplied) {
    return;
  }

  try {
    // `forward` keeps mousemove flowing to the page so it can flip back.
    mascotWindow.setIgnoreMouseEvents(target, { forward: true });
    // Only cache what actually stuck, so a throw cannot poison the cache.
    ignoreMouseApplied = target;
  } catch (error) {
    ignoreMouseApplied = false;
    logWarn(
      'mascot:applyIgnoreMouse',
      `Unable to set ignore mouse events: ${String(error)}`,
    );
  }
}

export function setMascotVisible(
  visible: boolean,
  options: IMascotChangeOptions = {},
): void {
  const current = getMascotState();
  const changed = current.visible !== visible;

  current.visible = visible;

  if (visible && (!mascotWindow || mascotWindow.isDestroyed())) {
    // The window was closed (or crashed): nothing else ever recreates it.
    createMascotWindow();
  } else if (mascotWindow && !mascotWindow.isDestroyed()) {
    if (visible && !mascotWindow.isVisible()) {
      // `showInactive` keeps focus where the user left it.
      mascotWindow.showInactive();
    } else if (!visible && mascotWindow.isVisible()) {
      mascotWindow.hide();
    }
  }

  if (changed) {
    scheduleSave();
  }

  menuBuilderRef?.setMascotVisibleChecked(visible);

  if (changed && options.notifyRenderer && menubarRef) {
    sendRendererEvent(menubarRef, EVENTS.MASCOT_VISIBILITY_CHANGED, visible);
  }
}

export function setMascotModel(
  modelId: string,
  options: IMascotChangeOptions = {},
): void {
  if (!isMascotModelId(modelId) && modelId !== vrmAssets?.trialManifest()?.id) {
    logWarn('mascot:setMascotModel', `Unknown mascot model "${modelId}"`);
    return;
  }

  const current = getMascotState();

  menuBuilderRef?.setMascotModelChecked(modelId);

  // Idempotent, *except* for a model whose last load failed: re-selecting it
  // has to be a real retry rather than a silent no-op.
  const isRetryAfterFailure = lastFailedModelId === modelId;

  if (current.model === modelId && !isRetryAfterFailure) {
    return;
  }

  if (current.model !== modelId) {
    current.model = modelId;
    scheduleSave();
  }

  sendToMascot(EVENTS.MASCOT_WIN_SET_MODEL, modelId);

  if (options.notifyRenderer && menubarRef) {
    sendRendererEvent(menubarRef, EVENTS.MASCOT_MODEL_CHANGED, modelId);
  }
}

export function setMascotScale(scale: number): void {
  const current = getMascotState();
  const next = clampMascotScale(scale, current.scale);

  if (current.scale === next) {
    return;
  }

  current.scale = next;
  scheduleSave();
  sendToMascot(EVENTS.MASCOT_WIN_SET_SCALE, next);
}

export function setMascotBadgeY(badgeY: number): void {
  const current = getMascotState();
  const next = clampMascotBadgeY(badgeY, current.badgeY);

  if (current.badgeY === next) {
    return;
  }

  current.badgeY = next;
  scheduleSave();
  sendToMascot(EVENTS.MASCOT_WIN_SET_BADGE_Y, next);
}

/** Resize the window around its bottom-right corner, then re-validate. */
export function setMascotWindowScale(windowScale: number): void {
  const current = getMascotState();
  const next = clampMascotWindowScale(windowScale, current.windowScale);

  if (current.windowScale === next) {
    return;
  }

  // A `null` position means "default placement": it must be recomputed for the
  // new size instead of anchoring whatever rectangle happens to be on screen.
  const isDefaultPosition = current.position === null;

  current.windowScale = next;
  scheduleSave();

  if (!mascotWindow || mascotWindow.isDestroyed()) {
    return;
  }

  const { width, height } = getWindowSize(next);

  let target: IMascotPosition;

  if (isDefaultPosition) {
    const fallback = getDefaultPosition(width, height);
    target = ensureOnScreen(fallback.x, fallback.y, width, height);
  } else {
    const [currentX, currentY] = mascotWindow.getPosition();
    const [oldWidth, oldHeight] = mascotWindow.getSize();

    target = ensureOnScreen(
      currentX + oldWidth - width,
      currentY + oldHeight - height,
      width,
      height,
    );
    current.position = target;
  }

  mascotWindow.setSize(width, height);
  mascotWindow.setPosition(target.x, target.y);

  sendToMascot(EVENTS.MASCOT_WIN_RESIZE, { width, height, scale: next });
}

export function setMascotBadgeCount(count: number): void {
  const next =
    typeof count === 'number' && Number.isFinite(count) && count > 0
      ? Math.floor(count)
      : 0;

  if (next === badgeCount) {
    return;
  }

  badgeCount = next;
  sendToMascot(EVENTS.MASCOT_WIN_SET_BADGE_COUNT, next);
}

export function resetMascotPosition(): void {
  const current = getMascotState();

  // Persist "no position" rather than a snapshot of today's bottom-right: the
  // default is then recomputed on every resize, restart and display change.
  if (current.position !== null) {
    current.position = null;
    scheduleSave();
  }

  if (!mascotWindow || mascotWindow.isDestroyed()) {
    return;
  }

  const [width, height] = mascotWindow.getSize();
  const fallback = getDefaultPosition(width, height);
  const position = ensureOnScreen(fallback.x, fallback.y, width, height);

  mascotWindow.setPosition(position.x, position.y);
}

/**
 * Restore every mascot setting to its default and forget the persisted file.
 * Used by "Reset GitChan", which must not leave the mascot behind.
 */
export function resetMascotState(): void {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }

  const defaults = defaultMascotState();

  state = defaults;
  lastFailedModelId = null;
  deleteMascotState();

  menuBuilderRef?.setMascotVisibleChecked(defaults.visible);
  menuBuilderRef?.setMascotModelChecked(defaults.model);

  if (!mascotWindow || mascotWindow.isDestroyed()) {
    return;
  }

  const { width, height } = getWindowSize(defaults.windowScale);
  const fallback = getDefaultPosition(width, height);
  const position = ensureOnScreen(fallback.x, fallback.y, width, height);

  mascotWindow.setSize(width, height);
  mascotWindow.setPosition(position.x, position.y);

  if (vrmAssets) {
    sendInit();
  }
  sendToMascot(EVENTS.MASCOT_WIN_SET_MODEL, defaults.model);
  sendToMascot(EVENTS.MASCOT_WIN_SET_SCALE, defaults.scale);
  sendToMascot(EVENTS.MASCOT_WIN_SET_BADGE_Y, defaults.badgeY);
  sendToMascot(EVENTS.MASCOT_WIN_RESIZE, {
    width,
    height,
    scale: defaults.windowScale,
  });

  if (defaults.visible && !mascotWindow.isVisible()) {
    mascotWindow.showInactive();
  }
}

/** Apply every mascot setting in one go (renderer startup sync). */
export function applyMascotSettings(settings: IMascotSettings): void {
  if (!settings) {
    return;
  }

  const current = getMascotState();
  const lowPowerChanged =
    vrmAssets && Boolean(current.lowPower) !== (settings.lowPower === true);
  if (lowPowerChanged) {
    current.lowPower = settings.lowPower === true;
    scheduleSave();
    sendInit();
  }
  if (!lowPowerChanged || current.model !== vrmAssets?.trialManifest()?.id) {
    setMascotModel(settings.model);
  }
  setMascotScale(settings.scale);
  setMascotBadgeY(settings.badgeY);
  setMascotWindowScale(settings.windowScale);
  setMascotVisible(settings.visible);
}

/** Re-validate the window position, e.g. after a display was unplugged. */
function revalidatePosition(): void {
  if (!mascotWindow || mascotWindow.isDestroyed()) {
    return;
  }

  const [x, y] = mascotWindow.getPosition();
  const [width, height] = mascotWindow.getSize();
  const position = ensureOnScreen(x, y, width, height);

  if (position.x !== x || position.y !== y) {
    mascotWindow.setPosition(position.x, position.y);
    getMascotState().position = position;
    scheduleSave();
  }
}

/**
 * Right click on the mascot window. A click on the artwork plays the right
 * click reaction first and opens the menu shortly after. Any other right click
 * opens the menu right away.
 */
export function handleMascotContextMenu(request?: IMascotContextMenu): void {
  if (!mascotWindow || mascotWindow.isDestroyed()) {
    return;
  }

  if (contextMenuTimer) {
    clearTimeout(contextMenuTimer);
    contextMenuTimer = null;
  }

  if (request?.react !== true) {
    openMascotContextMenu();
    return;
  }

  playMascotMotion('rightClick');

  contextMenuTimer = setTimeout(() => {
    contextMenuTimer = null;
    openMascotContextMenu();
  }, MASCOT_CONTEXT_MENU_DELAY_MS);
}

function openMascotContextMenu(): void {
  if (!mascotWindow || mascotWindow.isDestroyed()) {
    return;
  }

  const current = getMascotState();

  // Labels are English: the main process has no i18n catalogue.
  const trialChoices = [vrmAssets?.trialManifest()].filter(Boolean);
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Play reaction',
      click: () => playMascotMotion('random'),
    },
    { type: 'separator' },
    {
      label: `Open ${APPLICATION.NAME}`,
      click: () => menubarRef?.showWindow(),
    },
    { type: 'separator' },
    {
      label: 'Character',
      submenu: [...Object.values(MASCOT_MODELS), ...trialChoices].map(
        (mascotModel) => ({
          label: mascotModel.name,
          type: 'radio' as const,
          checked: current.model === mascotModel.id,
          click: () =>
            setMascotModel(mascotModel.id, {
              notifyRenderer: isMascotModelId(mascotModel.id),
            }),
        }),
      ),
    },
    {
      label: 'Reset position',
      click: () => resetMascotPosition(),
    },
    { type: 'separator' },
    {
      label: 'Hide mascot',
      click: () => setMascotVisible(false, { notifyRenderer: true }),
    },
    { type: 'separator' },
    {
      label: `Quit ${APPLICATION.NAME}`,
      click: () => app.quit(),
    },
  ];

  Menu.buildFromTemplate(template).popup({ window: mascotWindow });
}

/**
 * Register every mascot IPC handler. Must run *before* `createMascotWindow`
 * so the `MASCOT_WIN_READY` handshake can never be missed.
 */
export function setupMascotEvents(
  mb: Menubar,
  menuBuilder?: MenuBuilder,
): void {
  menubarRef = mb;
  menuBuilderRef = menuBuilder ?? null;

  const current = getMascotState();
  menuBuilderRef?.setMascotVisibleChecked(current.visible);
  menuBuilderRef?.setMascotModelChecked(current.model);

  // Registering twice would run every handler (and every side effect) twice.
  if (hasRegisteredEvents) {
    return;
  }

  hasRegisteredEvents = true;
  if (vrmAssets) {
    ipcMain.handle(EVENTS.MASCOT_WIN_READ_VRM, (event, id: unknown) =>
      event.sender === mascotWindow?.webContents && typeof id === 'string'
        ? vrmAssets.readMascotVrm(id)
        : null,
    );
    powerMonitor?.on('suspend', () => {
      suspended = true;
      updateRenderAllowed();
    });
    powerMonitor?.on('resume', () => {
      suspended = false;
      updateRenderAllowed();
    });
    powerMonitor?.on('lock-screen', () => {
      locked = true;
      updateRenderAllowed();
    });
    powerMonitor?.on('unlock-screen', () => {
      locked = false;
      updateRenderAllowed();
    });
  }

  /**
   * Renderer -> main
   */
  onMainEvent(EVENTS.MASCOT_SET_VISIBLE, (_, visible: boolean) => {
    setMascotVisible(visible);
  });

  onMainEvent(EVENTS.MASCOT_CHANGE_MODEL, (_, modelId: string) => {
    setMascotModel(modelId);
  });

  onMainEvent(EVENTS.MASCOT_SET_SCALE, (_, scale: number) => {
    setMascotScale(scale);
  });

  onMainEvent(EVENTS.MASCOT_SET_BADGE_Y, (_, badgeY: number) => {
    setMascotBadgeY(badgeY);
  });

  onMainEvent(EVENTS.MASCOT_SET_WINDOW_SCALE, (_, windowScale: number) => {
    setMascotWindowScale(windowScale);
  });

  onMainEvent(EVENTS.MASCOT_SET_BADGE_COUNT, (_, count: number) => {
    setMascotBadgeCount(count);
  });

  onMainEvent(EVENTS.MASCOT_SYNC_SETTINGS, (_, settings: IMascotSettings) => {
    applyMascotSettings(settings);

    // A model that failed to load was replaced by the default one, possibly
    // before the renderer had subscribed to MASCOT_MODEL_CHANGED. Re-announce
    // the model main actually ended up with so Settings converges.
    const applied = getMascotState().model;

    if (settings?.model && settings.model !== applied && menubarRef) {
      sendRendererEvent(menubarRef, EVENTS.MASCOT_MODEL_CHANGED, applied);
    }
  });

  onMainEvent(EVENTS.MASCOT_RESET_POSITION, () => {
    resetMascotPosition();
  });

  onMainEvent(
    EVENTS.MASCOT_NEW_NOTIFICATION,
    (_, data: IMascotNotification) => {
      // A hidden mascot must stay quiet: no bubble, no motion.
      if (!getMascotState().visible) {
        return;
      }

      sendToMascot(EVENTS.MASCOT_WIN_NOTIFY, data);
    },
  );

  /**
   * Mascot window -> main
   */
  onMainEvent(EVENTS.MASCOT_WIN_READY, () => {
    sendInit();
  });

  onMainEvent(EVENTS.MASCOT_WIN_DRAG_START, () => {
    if (!mascotWindow || mascotWindow.isDestroyed()) {
      return;
    }

    const [x, y] = mascotWindow.getPosition();
    dragStartPosition = { x, y };
    isDragging = true;
    applyIgnoreMouse();
  });

  onMainEvent(EVENTS.MASCOT_WIN_DRAG_MOVE, (_, { dx, dy }: IMascotDrag) => {
    if (!dragStartPosition || !mascotWindow || mascotWindow.isDestroyed()) {
      return;
    }

    const [width, height] = mascotWindow.getSize();
    const position = ensureOnScreen(
      dragStartPosition.x + dx,
      dragStartPosition.y + dy,
      width,
      height,
    );

    mascotWindow.setPosition(position.x, position.y);
    getMascotState().position = position;
    scheduleSave();
  });

  onMainEvent(EVENTS.MASCOT_WIN_DRAG_END, () => {
    isDragging = false;
    dragStartPosition = null;
    revalidatePosition();
    applyIgnoreMouse();
  });

  onMainEvent(EVENTS.MASCOT_WIN_SET_IGNORE_MOUSE, (_, ignore: boolean) => {
    ignoreMouseRequested = ignore;
    applyIgnoreMouse();
  });

  onMainEvent(
    EVENTS.MASCOT_WIN_CONTEXT_MENU,
    (_, request?: IMascotContextMenu) => {
      handleMascotContextMenu(request);
    },
  );

  onMainEvent(EVENTS.MASCOT_WIN_OPEN_APP, () => {
    menubarRef?.showWindow();
  });

  onMainEvent(
    EVENTS.MASCOT_WIN_MODEL_LOADED,
    (_, { modelId, ok }: IMascotModelLoaded) => {
      if (ok) {
        if (lastFailedModelId === modelId) {
          lastFailedModelId = null;
        }

        return;
      }

      lastFailedModelId = modelId;

      logWarn(
        'mascot:modelLoaded',
        `Mascot model "${modelId}" failed to load in the mascot window`,
      );

      if (modelId !== DEFAULT_MASCOT_MODEL) {
        setMascotModel(DEFAULT_MASCOT_MODEL, { notifyRenderer: true });
      }
    },
  );

  /**
   * Multi-display safety + persistence lifecycle
   */
  screen.on('display-removed', revalidatePosition);
  screen.on('display-metrics-changed', revalidatePosition);

  app.on('before-quit', flushMascotState);
}
