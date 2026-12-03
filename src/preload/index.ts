import { contextBridge, ipcRenderer, webFrame } from 'electron';

import { APPLICATION } from '../shared/constants';
import { EVENTS, type IMascotSettings } from '../shared/events';
import { logError } from '../shared/logger';
import { isLinux, isMacOS, isWindows } from '../shared/platform';
import type { WebhookStatus, WebhookUpdate } from '../shared/webhook';

import { invokeMainEvent, onRendererEvent, sendMainEvent } from './utils';

export const api = {
  openExternalLink: (url: string, openInForeground: boolean) => {
    sendMainEvent(EVENTS.OPEN_EXTERNAL, {
      url: url,
      activate: openInForeground,
    });
  },

  encryptValue: (value: string) =>
    invokeMainEvent(EVENTS.SAFE_STORAGE_ENCRYPT, value),

  decryptValue: (value: string) =>
    invokeMainEvent(EVENTS.SAFE_STORAGE_DECRYPT, value),

  setAutoLaunch: (value: boolean) =>
    sendMainEvent(EVENTS.UPDATE_AUTO_LAUNCH, {
      openAtLogin: value,
    }),

  setKeyboardShortcut: (keyboardShortcut: boolean) => {
    sendMainEvent(EVENTS.UPDATE_KEYBOARD_SHORTCUT, {
      enabled: keyboardShortcut,
      keyboardShortcut: APPLICATION.DEFAULT_KEYBOARD_SHORTCUT,
    });
  },

  tray: {
    updateColor: (notificationsCount = 0) => {
      sendMainEvent(EVENTS.UPDATE_ICON_COLOR, notificationsCount);
    },

    updateTitle: (title = '') => sendMainEvent(EVENTS.UPDATE_ICON_TITLE, title),

    useAlternateIdleIcon: (value: boolean) =>
      sendMainEvent(EVENTS.USE_ALTERNATE_IDLE_ICON, value),

    useUnreadActiveIcon: (value: boolean) =>
      sendMainEvent(EVENTS.USE_UNREAD_ACTIVE_ICON, value),
  },

  mascot: {
    notify: (type: string, message: string, subject?: string) => {
      sendMainEvent(EVENTS.MASCOT_NEW_NOTIFICATION, {
        type,
        message,
        ...(subject && { subject }),
      });
    },

    setVisible: (visible: boolean) => {
      sendMainEvent(EVENTS.MASCOT_SET_VISIBLE, visible);
    },

    changeModel: (modelId: string) => {
      sendMainEvent(EVENTS.MASCOT_CHANGE_MODEL, modelId);
    },

    setScale: (scale: number) => {
      sendMainEvent(EVENTS.MASCOT_SET_SCALE, scale);
    },

    setBadgeY: (y: number) => {
      sendMainEvent(EVENTS.MASCOT_SET_BADGE_Y, y);
    },

    setWindowScale: (scale: number) => {
      sendMainEvent(EVENTS.MASCOT_SET_WINDOW_SCALE, scale);
    },

    setBadgeCount: (count: number) => {
      sendMainEvent(EVENTS.MASCOT_SET_BADGE_COUNT, count);
    },

    syncSettings: (settings: IMascotSettings) => {
      sendMainEvent(EVENTS.MASCOT_SYNC_SETTINGS, settings);
    },

    resetPosition: () => {
      sendMainEvent(EVENTS.MASCOT_RESET_POSITION);
    },

    onVisibilityChanged: (callback: (visible: boolean) => void) => {
      onRendererEvent(EVENTS.MASCOT_VISIBILITY_CHANGED, (_, visible) =>
        callback(visible as boolean),
      );
    },

    onModelChanged: (callback: (modelId: string) => void) => {
      onRendererEvent(EVENTS.MASCOT_MODEL_CHANGED, (_, modelId) =>
        callback(modelId as string),
      );
    },
  },

  webhook: {
    get: (): Promise<WebhookStatus> =>
      ipcRenderer.invoke(EVENTS.WEBHOOK_STATUS),
    save: (update: WebhookUpdate): Promise<WebhookStatus> =>
      ipcRenderer.invoke(EVENTS.WEBHOOK_SAVE, update),
    reset: (): Promise<WebhookStatus> =>
      ipcRenderer.invoke(EVENTS.WEBHOOK_RESET),
    copyAddress: (kind: 'public' | 'local'): Promise<boolean> =>
      ipcRenderer.invoke(EVENTS.WEBHOOK_COPY_ADDRESS, kind),
    onDelivery: (callback: (at: number) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, at: number) =>
        callback(at);
      ipcRenderer.on(EVENTS.WEBHOOK_DELIVERY, listener);
      return () => {
        ipcRenderer.removeListener(EVENTS.WEBHOOK_DELIVERY, listener);
      };
    },
    onRefresh: (callback: () => void) => {
      const listener = () => callback();
      ipcRenderer.on(EVENTS.WEBHOOK_REFRESH, listener);
      return () => {
        ipcRenderer.removeListener(EVENTS.WEBHOOK_REFRESH, listener);
      };
    },
  },

  notificationSoundPath: () => invokeMainEvent(EVENTS.NOTIFICATION_SOUND_PATH),

  notificationSoundPathByType: (type: string) =>
    invokeMainEvent(EVENTS.NOTIFICATION_SOUND_PATH_BY_TYPE, type),

  twemojiDirectory: () => invokeMainEvent(EVENTS.TWEMOJI_DIRECTORY),

  platform: {
    isLinux: () => isLinux(),

    isMacOS: () => isMacOS(),

    isWindows: () => isWindows(),
  },

  app: {
    hide: () => sendMainEvent(EVENTS.WINDOW_HIDE),

    show: () => sendMainEvent(EVENTS.WINDOW_SHOW),

    quit: () => sendMainEvent(EVENTS.QUIT),

    version: async () => {
      if (process.env.NODE_ENV === 'development') {
        return 'dev';
      }

      const version = await invokeMainEvent(EVENTS.VERSION);

      return `v${version}`;
    },
  },

  zoom: {
    getLevel: () => webFrame.getZoomLevel(),

    setLevel: (zoomLevel: number) => webFrame.setZoomLevel(zoomLevel),
  },

  onResetApp: (callback: () => void) => {
    onRendererEvent(EVENTS.RESET_APP, () => callback());
  },

  onAuthCallback: (callback: (url: string) => void) => {
    onRendererEvent(EVENTS.AUTH_CALLBACK, (_, url) => callback(url as string));
  },

  onSystemThemeUpdate: (callback: (theme: string) => void) => {
    onRendererEvent(EVENTS.UPDATE_THEME, (_, theme) =>
      callback(theme as string),
    );
  },

  raiseNativeNotification: (title: string, body: string, url?: string) => {
    const notification = new Notification(title, { body: body, silent: true });
    notification.onclick = () => {
      if (url) {
        api.app.hide();
        api.openExternalLink(url, true);
      } else {
        api.app.show();
      }
    };

    return notification;
  },
};

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('gitify', api);
  } catch (error) {
    logError('preload', 'Failed to expose API to renderer', error);
  }
} else {
  window.gitify = api;
}
