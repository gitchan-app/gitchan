import { contextBridge, ipcRenderer } from 'electron';

import { MASCOT_ILLUSTRATIONS } from '../shared/constants';
import type {
  IMascotInit,
  IMascotNotification,
  IMascotResize,
} from '../shared/events';
import { EVENTS } from '../shared/events';

contextBridge.exposeInMainWorld('gitchanMascot', {
  illustratedModels: Object.keys(MASCOT_ILLUSTRATIONS),

  ready: () => {
    ipcRenderer.send(EVENTS.MASCOT_WIN_READY);
  },

  onInit: (callback: (data: IMascotInit) => void) => {
    ipcRenderer.on(EVENTS.MASCOT_WIN_INIT, (_, data) => callback(data));
  },

  onNotify: (callback: (data: IMascotNotification) => void) => {
    ipcRenderer.on(EVENTS.MASCOT_WIN_NOTIFY, (_, data) => callback(data));
  },

  onSetModel: (callback: (modelId: string) => void) => {
    ipcRenderer.on(EVENTS.MASCOT_WIN_SET_MODEL, (_, modelId) =>
      callback(modelId),
    );
  },

  onSetScale: (callback: (scale: number) => void) => {
    ipcRenderer.on(EVENTS.MASCOT_WIN_SET_SCALE, (_, scale) => callback(scale));
  },

  onSetBadgeY: (callback: (y: number) => void) => {
    ipcRenderer.on(EVENTS.MASCOT_WIN_SET_BADGE_Y, (_, y) => callback(y));
  },

  onSetBadgeCount: (callback: (count: number) => void) => {
    ipcRenderer.on(EVENTS.MASCOT_WIN_SET_BADGE_COUNT, (_, count) =>
      callback(count),
    );
  },

  onResize: (callback: (data: IMascotResize) => void) => {
    ipcRenderer.on(EVENTS.MASCOT_WIN_RESIZE, (_, data) => callback(data));
  },

  dragStart: () => {
    ipcRenderer.send(EVENTS.MASCOT_WIN_DRAG_START);
  },

  dragMove: (dx: number, dy: number) => {
    ipcRenderer.send(EVENTS.MASCOT_WIN_DRAG_MOVE, { dx, dy });
  },

  dragEnd: () => {
    ipcRenderer.send(EVENTS.MASCOT_WIN_DRAG_END);
  },

  setIgnoreMouse: (ignore: boolean) => {
    ipcRenderer.send(EVENTS.MASCOT_WIN_SET_IGNORE_MOUSE, ignore);
  },

  openContextMenu: () => {
    ipcRenderer.send(EVENTS.MASCOT_WIN_CONTEXT_MENU);
  },

  openApp: () => {
    ipcRenderer.send(EVENTS.MASCOT_WIN_OPEN_APP);
  },

  modelLoaded: (modelId: string, ok: boolean) => {
    ipcRenderer.send(EVENTS.MASCOT_WIN_MODEL_LOADED, { modelId, ok });
  },

  onPlayMotion: (callback: (kind: string) => void) => {
    ipcRenderer.on(EVENTS.MASCOT_WIN_PLAY_MOTION, (_, kind) => callback(kind));
  },
});
