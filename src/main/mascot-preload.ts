import { contextBridge, ipcRenderer } from 'electron';

import { MASCOT_ILLUSTRATIONS, MASCOT_MODELS } from '../shared/constants';
import type {
  IMascotContextMenu,
  IMascotInit,
  IMascotNotification,
  IMascotResize,
} from '../shared/events';
import { EVENTS } from '../shared/events';
import {
  MASCOT_RIGS,
  reactionExpression,
  sampleRigExpression,
} from '../shared/mascot-rigs';
import { layoutVrmFrame } from '../shared/mascot-vrm';

import {
  ARTWORK_MARGIN_PX,
  getRigTransform,
  type IArtworkBox,
  type IRigFrame,
  placeArtwork,
} from './mascot-layout';
import {
  combinePoses,
  type IMascotMotionContext,
  type IMascotPose,
  type MascotEffectId,
  type MascotMotionKind,
  planMascotMotion,
  sampleIdlePose,
  sampleMascotEffect,
} from './mascot-motion';

declare const __GITCHAN_EDITION__: 'personal' | 'company';

contextBridge.exposeInMainWorld('gitchanMascot', {
  live2dModels: Object.values(MASCOT_MODELS)
    .filter(({ kind }) => kind === 'live2d')
    .map(({ id, name }) => ({ id, name })),
  rigs: MASCOT_RIGS,
  rigExpression: { reaction: reactionExpression, sample: sampleRigExpression },
  illustratedModels: Object.keys(MASCOT_ILLUSTRATIONS),

  /** Pure motion helpers. The page calls them every frame to pose the mascot. */
  motion: {
    plan: (kind: MascotMotionKind, context: IMascotMotionContext) =>
      planMascotMotion(kind, {
        live2dGroups: context.live2dGroups,
        reducedMotion: context.reducedMotion,
      }),
    sampleEffect: (
      effect: MascotEffectId,
      elapsedMs: number,
      amplitude: number,
    ) => sampleMascotEffect(effect, elapsedMs, amplitude),
    sampleIdle: (timeMs: number, reducedMotion: boolean) =>
      sampleIdlePose(timeMs, reducedMotion),
    combine: combinePoses,
  },

  /** Pure layout helpers. The page places each model by the artwork it draws. */
  layout: {
    margin: ARTWORK_MARGIN_PX,
    place: (
      box: IArtworkBox | null,
      authored: { scale: number; anchorX: number; windowWidth: number },
    ) => placeArtwork(box, authored),
    rig: (pose: IMascotPose, frame: IRigFrame) => getRigTransform(pose, frame),
  },

  ...(__GITCHAN_EDITION__ === 'personal' && {
    hasSkills: true,
    layoutVrmFrame,
    readVrm: (id: string) => ipcRenderer.invoke(EVENTS.MASCOT_WIN_READ_VRM, id),
    onRenderAllowed: (callback: (allowed: boolean) => void) => {
      ipcRenderer.on(EVENTS.MASCOT_WIN_RENDER_ALLOWED, (_, allowed) =>
        callback(allowed),
      );
    },
  }),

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

  openContextMenu: (react: boolean) => {
    const request: IMascotContextMenu = { react: react === true };
    ipcRenderer.send(EVENTS.MASCOT_WIN_CONTEXT_MENU, request);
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
