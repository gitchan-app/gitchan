import fs from 'node:fs';
import path from 'node:path';

import { app } from 'electron';

import {
  DEFAULT_MASCOT_MODEL,
  MASCOT_MODELS,
  type MascotModelId,
} from '../shared/constants';
import { logWarn } from '../shared/logger';

declare const __GITCHAN_EDITION__: 'personal' | 'company';

export const MASCOT_STATE_FILE_NAME = 'mascot-state.json';

/** Allowed ranges for every numeric mascot setting. */
export const MASCOT_SCALE_MIN = 50;
export const MASCOT_SCALE_MAX = 150;
export const MASCOT_BADGE_Y_MIN = 20;
export const MASCOT_BADGE_Y_MAX = 200;
export const MASCOT_WINDOW_SCALE_MIN = 50;
export const MASCOT_WINDOW_SCALE_MAX = 200;

export interface IMascotPosition {
  x: number;
  y: number;
}

export interface IMascotState {
  model: MascotModelId;
  scale: number;
  badgeY: number;
  windowScale: number;
  visible: boolean;
  lowPower?: boolean;
  /** `null` means "place at the bottom-right of the primary display work area". */
  position: IMascotPosition | null;
}

/** A fresh copy of the default state. Never share a single mutable object. */
export function defaultMascotState(): IMascotState {
  return {
    model: DEFAULT_MASCOT_MODEL,
    scale: 100,
    badgeY: 60,
    windowScale: 100,
    visible: true,
    position: null,
  };
}

export function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.round(Math.min(Math.max(value, min), max));
}

export function clampMascotScale(value: unknown, fallback = 100): number {
  return clampNumber(value, MASCOT_SCALE_MIN, MASCOT_SCALE_MAX, fallback);
}

export function clampMascotBadgeY(value: unknown, fallback = 60): number {
  return clampNumber(value, MASCOT_BADGE_Y_MIN, MASCOT_BADGE_Y_MAX, fallback);
}

export function clampMascotWindowScale(value: unknown, fallback = 100): number {
  return clampNumber(
    value,
    MASCOT_WINDOW_SCALE_MIN,
    MASCOT_WINDOW_SCALE_MAX,
    fallback,
  );
}

export function isMascotModelId(value: unknown): value is MascotModelId {
  return (
    typeof value === 'string' &&
    Object.hasOwn(MASCOT_MODELS, value as MascotModelId)
  );
}

function sanitizePosition(value: unknown): IMascotPosition | null {
  if (value === null || typeof value !== 'object') {
    return null;
  }

  const { x, y } = value as Record<string, unknown>;

  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    return null;
  }

  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * Coerce arbitrary parsed JSON into a valid `IMascotState`.
 * Every field falls back to its default when missing or out of range.
 */
export function sanitizeMascotState(raw: unknown): IMascotState {
  const defaults = defaultMascotState();

  if (raw === null || typeof raw !== 'object') {
    return defaults;
  }

  const candidate = raw as Record<string, unknown>;

  return {
    model: isMascotModelId(candidate.model) ? candidate.model : defaults.model,
    scale: clampMascotScale(candidate.scale, defaults.scale),
    badgeY: clampMascotBadgeY(candidate.badgeY, defaults.badgeY),
    windowScale: clampMascotWindowScale(
      candidate.windowScale,
      defaults.windowScale,
    ),
    visible:
      typeof candidate.visible === 'boolean'
        ? candidate.visible
        : defaults.visible,
    position: sanitizePosition(candidate.position),
    ...(__GITCHAN_EDITION__ === 'personal' &&
      candidate.lowPower === true && { lowPower: true }),
  };
}

export function getMascotStatePath(): string {
  return path.join(app.getPath('userData'), MASCOT_STATE_FILE_NAME);
}

/** Read the persisted state, falling back to defaults for missing/corrupt files. */
export function loadMascotState(): IMascotState {
  const filePath = getMascotStatePath();

  try {
    if (!fs.existsSync(filePath)) {
      return defaultMascotState();
    }

    const stored = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const state = sanitizeMascotState(stored);
    if (typeof stored?.model === 'string' && stored.model !== state.model) {
      saveMascotState(state);
    }
    return state;
  } catch (error) {
    logWarn(
      'mascot-state:loadMascotState',
      `Unable to read ${filePath}, falling back to defaults: ${String(error)}`,
    );
    return defaultMascotState();
  }
}

/**
 * Persist the state atomically: a crash mid-write leaves the previous file
 * intact instead of a truncated one that would reset every mascot setting.
 */
export function saveMascotState(state: IMascotState): void {
  const filePath = getMascotStatePath();
  const tempPath = `${filePath}.tmp`;

  try {
    fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    logWarn(
      'mascot-state:saveMascotState',
      `Unable to write ${filePath}: ${String(error)}`,
    );
  }
}

/** Remove the persisted state, e.g. when the user resets the app. */
export function deleteMascotState(): void {
  const filePath = getMascotStatePath();

  try {
    fs.rmSync(filePath, { force: true });
  } catch (error) {
    logWarn(
      'mascot-state:deleteMascotState',
      `Unable to delete ${filePath}: ${String(error)}`,
    );
  }
}
