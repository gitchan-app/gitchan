import { APPLICATION } from './constants';
import type { IVrmManifest } from './mascot-vrm';
import type { WebhookUpdate } from './webhook';

const P = APPLICATION.EVENT_PREFIX;

export const EVENTS = {
  AUTH_CALLBACK: `${P}auth-callback`,
  QUIT: `${P}quit`,
  WINDOW_SHOW: `${P}window-show`,
  WINDOW_HIDE: `${P}window-hide`,
  VERSION: `${P}version`,
  UPDATE_ICON_COLOR: `${P}update-icon-color`,
  UPDATE_ICON_TITLE: `${P}update-icon-title`,
  USE_ALTERNATE_IDLE_ICON: `${P}use-alternate-idle-icon`,
  USE_UNREAD_ACTIVE_ICON: `${P}use-unread-active-icon`,
  UPDATE_KEYBOARD_SHORTCUT: `${P}update-keyboard-shortcut`,
  UPDATE_AUTO_LAUNCH: `${P}update-auto-launch`,
  SAFE_STORAGE_ENCRYPT: `${P}safe-storage-encrypt`,
  SAFE_STORAGE_DECRYPT: `${P}safe-storage-decrypt`,
  NOTIFICATION_SOUND_PATH: `${P}notification-sound-path`,
  NOTIFICATION_SOUND_PATH_BY_TYPE: `${P}notification-sound-path-by-type`,
  OPEN_EXTERNAL: `${P}open-external`,
  RESET_APP: `${P}reset-app`,
  UPDATE_THEME: `${P}update-theme`,
  TWEMOJI_DIRECTORY: `${P}twemoji-directory`,
  WEBHOOK_STATUS: `${P}webhook-status`,
  WEBHOOK_SAVE: `${P}webhook-save`,
  WEBHOOK_RESET: `${P}webhook-reset`,
  WEBHOOK_COPY_ADDRESS: `${P}webhook-copy-address`,
  WEBHOOK_DELIVERY: `${P}webhook-delivery`,
  WEBHOOK_REFRESH: `${P}webhook-refresh`,
  // GitChan Mascot Events
  // renderer -> main (send, no response)
  MASCOT_NEW_NOTIFICATION: `${P}mascot-new-notification`,
  MASCOT_SET_VISIBLE: `${P}mascot-set-visible`,
  MASCOT_CHANGE_MODEL: `${P}mascot-change-model`,
  MASCOT_SET_SCALE: `${P}mascot-set-scale`,
  MASCOT_SET_BADGE_Y: `${P}mascot-set-badge-y`,
  MASCOT_SET_WINDOW_SCALE: `${P}mascot-set-window-scale`,
  MASCOT_SET_BADGE_COUNT: `${P}mascot-set-badge-count`,
  MASCOT_WIN_RENDER_ALLOWED: `${P}mascot-win-render-allowed`,
  MASCOT_WIN_READ_VRM: `${P}mascot-win-read-vrm`,
  MASCOT_SYNC_SETTINGS: `${P}mascot-sync-settings`,
  MASCOT_RESET_POSITION: `${P}mascot-reset-position`,
  // main -> renderer (main window)
  MASCOT_VISIBILITY_CHANGED: `${P}mascot-visibility-changed`,
  MASCOT_MODEL_CHANGED: `${P}mascot-model-changed`,
  // mascot window <-> main (mascot-preload.ts only)
  MASCOT_WIN_READY: `${P}mascot-win-ready`,
  MASCOT_WIN_INIT: `${P}mascot-win-init`,
  MASCOT_WIN_NOTIFY: `${P}mascot-win-notify`,
  MASCOT_WIN_SET_MODEL: `${P}mascot-win-set-model`,
  MASCOT_WIN_SET_SCALE: `${P}mascot-win-set-scale`,
  MASCOT_WIN_SET_BADGE_Y: `${P}mascot-win-set-badge-y`,
  MASCOT_WIN_SET_BADGE_COUNT: `${P}mascot-win-set-badge-count`,
  MASCOT_WIN_RESIZE: `${P}mascot-win-resize`,
  MASCOT_WIN_DRAG_START: `${P}mascot-win-drag-start`,
  MASCOT_WIN_DRAG_MOVE: `${P}mascot-win-drag-move`,
  MASCOT_WIN_DRAG_END: `${P}mascot-win-drag-end`,
  MASCOT_WIN_SET_IGNORE_MOUSE: `${P}mascot-win-set-ignore-mouse`,
  MASCOT_WIN_CONTEXT_MENU: `${P}mascot-win-context-menu`,
  MASCOT_WIN_MODEL_LOADED: `${P}mascot-win-model-loaded`,
  MASCOT_WIN_OPEN_APP: `${P}mascot-win-open-app`,
  MASCOT_WIN_PLAY_MOTION: `${P}mascot-win-play-motion`,
} as const;

export type EventType = (typeof EVENTS)[keyof typeof EVENTS];

export interface IAutoLaunch {
  openAtLogin: boolean;
}

export interface IKeyboardShortcut {
  enabled: boolean;
  keyboardShortcut: string;
}

export interface IOpenExternal {
  url: string;
  activate: boolean;
}

export interface IMascotNotification {
  type: string;
  subject?: string;
  message: string;
}

export interface IMascotSettings {
  model: string;
  scale: number;
  badgeY: number;
  windowScale: number;
  visible: boolean;
  lowPower?: boolean;
}

export interface IMascotInit extends IMascotSettings {
  trial?: IVrmManifest;
  renderAllowed?: boolean;
  width: number;
  height: number;
  badgeCount: number;
  locale: string;
  /**
   * Whether the platform supports `setIgnoreMouseEvents(_, { forward: true })`.
   * `false` (Linux) means the page must stay fully interactive, because mouse
   * move events would never be forwarded back to turn click-through off again.
   */
  clickThrough: boolean;
}

export interface IMascotDrag {
  dx: number;
  dy: number;
}

export interface IMascotModelLoaded {
  modelId: string;
  ok: boolean;
}

export interface IMascotResize {
  width: number;
  height: number;
  scale: number;
}

export interface IMascotContextMenu {
  /**
   * True when the right click landed on the mascot artwork. The mascot then
   * plays its right click reaction before the menu opens.
   */
  react: boolean;
}

export type EventData =
  | string
  | number
  | boolean
  | IKeyboardShortcut
  | IAutoLaunch
  | IOpenExternal
  | IMascotNotification
  | IMascotSettings
  | IMascotInit
  | IMascotDrag
  | IMascotModelLoaded
  | IMascotResize
  | IMascotContextMenu
  | WebhookUpdate;
