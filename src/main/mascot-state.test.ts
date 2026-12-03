import path from 'node:path';

const existsSyncMock = jest.fn();
const readFileSyncMock = jest.fn();
const writeFileSyncMock = jest.fn();
const renameSyncMock = jest.fn();
const rmSyncMock = jest.fn();

const fsMock = {
  existsSync: (...a: unknown[]) => existsSyncMock(...a),
  readFileSync: (...a: unknown[]) => readFileSyncMock(...a),
  writeFileSync: (...a: unknown[]) => writeFileSyncMock(...a),
  renameSync: (...a: unknown[]) => renameSyncMock(...a),
  rmSync: (...a: unknown[]) => rmSyncMock(...a),
};

jest.mock('node:fs', () => ({
  __esModule: true,
  default: fsMock,
  ...fsMock,
}));

const getPathMock: jest.Mock = jest.fn(() => '/User/Data');

jest.mock('electron', () => ({
  app: { getPath: (...a: unknown[]) => getPathMock(...a) },
}));

const logWarnMock = jest.fn();
jest.mock('../shared/logger', () => ({
  logWarn: (...a: unknown[]) => logWarnMock(...a),
}));

import { MASCOT_MODELS } from '../shared/constants';

import {
  clampMascotBadgeY,
  clampMascotScale,
  clampMascotWindowScale,
  clampNumber,
  defaultMascotState,
  deleteMascotState,
  getMascotStatePath,
  isMascotModelId,
  loadMascotState,
  MASCOT_STATE_FILE_NAME,
  sanitizeMascotState,
  saveMascotState,
} from './mascot-state';

const statePath = path.join('/User/Data', MASCOT_STATE_FILE_NAME);

/** Characters from the original roster that are still available. */
const LEGACY_MASCOT_IDS = [
  'hiyori',
  'haru',
  'mao',
  'mark',
  'rice',
  'wanko',
  'sprout',
  'ember',
  'mochi',
  'bolt',
  'orbit',
  'cloud',
  'puddle',
  'nibble',
  'wink',
];
const tempStatePath = `${statePath}.tmp`;

describe('main/mascot-state', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('defaultMascotState', () => {
    it('returns the documented defaults', () => {
      expect(defaultMascotState()).toEqual({
        model: 'hiyori',
        scale: 100,
        badgeY: 60,
        windowScale: 100,
        visible: true,
        position: null,
      });
    });

    it('returns a fresh object each time', () => {
      const first = defaultMascotState();
      first.scale = 123;
      expect(defaultMascotState().scale).toBe(100);
    });
  });

  describe('clampNumber', () => {
    it('clamps into range and rounds', () => {
      expect(clampNumber(10, 50, 150, 100)).toBe(50);
      expect(clampNumber(500, 50, 150, 100)).toBe(150);
      expect(clampNumber(99.6, 50, 150, 100)).toBe(100);
    });

    it('falls back for non-finite and non-numeric values', () => {
      expect(clampNumber(Number.NaN, 50, 150, 100)).toBe(100);
      expect(clampNumber(Number.POSITIVE_INFINITY, 50, 150, 100)).toBe(100);
      expect(clampNumber('120', 50, 150, 100)).toBe(100);
      expect(clampNumber(undefined, 50, 150, 100)).toBe(100);
    });
  });

  describe('range specific clamps', () => {
    it('clamps scale to 50..150', () => {
      expect(clampMascotScale(49)).toBe(50);
      expect(clampMascotScale(151)).toBe(150);
    });

    it('clamps badge Y to 20..200', () => {
      expect(clampMascotBadgeY(0)).toBe(20);
      expect(clampMascotBadgeY(9000)).toBe(200);
    });

    it('clamps window scale to 50..200', () => {
      expect(clampMascotWindowScale(10)).toBe(50);
      expect(clampMascotWindowScale(1000)).toBe(200);
    });
  });

  describe('isMascotModelId', () => {
    it('accepts known models', () => {
      expect(isMascotModelId('hiyori')).toBe(true);
      expect(isMascotModelId('wanko')).toBe(true);
    });

    it('accepts every retained character from the original roster', () => {
      for (const id of LEGACY_MASCOT_IDS) {
        expect(isMascotModelId(id)).toBe(true);
      }
    });

    it('accepts every character in the roster', () => {
      expect(Object.keys(MASCOT_MODELS)).toHaveLength(38);

      for (const id of Object.keys(MASCOT_MODELS)) {
        expect(isMascotModelId(id)).toBe(true);
      }
    });

    it('rejects anything else', () => {
      expect(isMascotModelId('nope')).toBe(false);
      expect(isMascotModelId('toString')).toBe(false);
      expect(isMascotModelId(42)).toBe(false);
      expect(isMascotModelId(null)).toBe(false);
    });
  });

  describe('sanitizeMascotState', () => {
    it('keeps valid values as-is', () => {
      const state = {
        model: 'mark',
        scale: 120,
        badgeY: 80,
        windowScale: 150,
        visible: false,
        position: { x: 10, y: 20 },
      };
      expect(sanitizeMascotState(state)).toEqual(state);
    });

    it('falls back to defaults for non-objects', () => {
      expect(sanitizeMascotState(null)).toEqual(defaultMascotState());
      expect(sanitizeMascotState('boom')).toEqual(defaultMascotState());
    });

    it('clamps out of range numbers and rejects unknown models', () => {
      expect(
        sanitizeMascotState({
          model: 'unknown-model',
          scale: 9999,
          badgeY: -5,
          windowScale: 0,
          visible: 'yes',
        }),
      ).toEqual({
        model: 'hiyori',
        scale: 150,
        badgeY: 20,
        windowScale: 50,
        visible: true,
        position: null,
      });
    });

    it('rejects malformed positions', () => {
      expect(sanitizeMascotState({ position: { x: 1 } }).position).toBeNull();
      expect(
        sanitizeMascotState({ position: { x: 'a', y: 2 } }).position,
      ).toBeNull();
      expect(
        sanitizeMascotState({ position: { x: Number.NaN, y: 2 } }).position,
      ).toBeNull();
      expect(sanitizeMascotState({ position: 'nope' }).position).toBeNull();
    });

    it('rounds valid positions', () => {
      expect(sanitizeMascotState({ position: { x: 1.4, y: -2.6 } })).toEqual(
        expect.objectContaining({ position: { x: 1, y: -3 } }),
      );
    });
  });

  describe('getMascotStatePath', () => {
    it('resolves inside userData', () => {
      expect(getMascotStatePath()).toBe(statePath);
      expect(getPathMock).toHaveBeenCalledWith('userData');
    });
  });

  describe('loadMascotState', () => {
    it('returns defaults when the file does not exist', () => {
      existsSyncMock.mockReturnValue(false);
      expect(loadMascotState()).toEqual(defaultMascotState());
      expect(readFileSyncMock).not.toHaveBeenCalled();
    });

    it.each(
      LEGACY_MASCOT_IDS,
    )('keeps a previously saved %s selection', (model) => {
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockReturnValue(JSON.stringify({ model }));

      expect(loadMascotState().model).toBe(model);
    });

    it('loads the default character for a saved natori selection', () => {
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockReturnValue(
        JSON.stringify({ model: 'natori', scale: 120, visible: false }),
      );

      expect(loadMascotState()).toEqual({
        ...defaultMascotState(),
        scale: 120,
        visible: false,
      });
    });

    it('reads and sanitizes an existing file', () => {
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockReturnValue(
        JSON.stringify({ model: 'rice', scale: 200, visible: false }),
      );

      expect(loadMascotState()).toEqual({
        model: 'rice',
        scale: 150,
        badgeY: 60,
        windowScale: 100,
        visible: false,
        position: null,
      });
      expect(readFileSyncMock).toHaveBeenCalledWith(statePath, 'utf8');
    });

    it('writes a fallback for a saved id outside the roster', () => {
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockReturnValue(
        JSON.stringify({ model: 'unavailable' }),
      );

      expect(loadMascotState()).toEqual(defaultMascotState());
      expect(writeFileSyncMock).toHaveBeenCalledWith(
        tempStatePath,
        JSON.stringify(defaultMascotState(), null, 2),
        'utf8',
      );
      expect(renameSyncMock).toHaveBeenCalledWith(tempStatePath, statePath);
    });

    it('falls back to defaults and warns on corrupt JSON', () => {
      existsSyncMock.mockReturnValue(true);
      readFileSyncMock.mockReturnValue('{ not json');

      expect(loadMascotState()).toEqual(defaultMascotState());
      expect(logWarnMock).toHaveBeenCalledWith(
        'mascot-state:loadMascotState',
        expect.stringContaining(statePath),
      );
    });

    it('falls back to defaults and warns when reading throws', () => {
      existsSyncMock.mockImplementation(() => {
        throw new Error('EACCES');
      });

      expect(loadMascotState()).toEqual(defaultMascotState());
      expect(logWarnMock).toHaveBeenCalled();
    });
  });

  describe('saveMascotState', () => {
    it('writes pretty printed JSON to a temp file then renames it', () => {
      const state = defaultMascotState();
      saveMascotState(state);

      expect(writeFileSyncMock).toHaveBeenCalledWith(
        tempStatePath,
        JSON.stringify(state, null, 2),
        'utf8',
      );
      expect(renameSyncMock).toHaveBeenCalledWith(tempStatePath, statePath);
    });

    it('never touches the real file when the temp write fails', () => {
      writeFileSyncMock.mockImplementation(() => {
        throw new Error('ENOSPC');
      });

      saveMascotState(defaultMascotState());

      expect(renameSyncMock).not.toHaveBeenCalled();
    });

    it('warns instead of throwing when the write fails', () => {
      writeFileSyncMock.mockImplementation(() => {
        throw new Error('ENOSPC');
      });

      expect(() => saveMascotState(defaultMascotState())).not.toThrow();
      expect(logWarnMock).toHaveBeenCalledWith(
        'mascot-state:saveMascotState',
        expect.stringContaining(statePath),
      );
    });
  });

  describe('deleteMascotState', () => {
    it('removes the persisted file, tolerating a missing one', () => {
      deleteMascotState();

      expect(rmSyncMock).toHaveBeenCalledWith(statePath, { force: true });
    });

    it('warns instead of throwing when the delete fails', () => {
      rmSyncMock.mockImplementation(() => {
        throw new Error('EPERM');
      });

      expect(() => deleteMascotState()).not.toThrow();
      expect(logWarnMock).toHaveBeenCalledWith(
        'mascot-state:deleteMascotState',
        expect.stringContaining(statePath),
      );
    });
  });
});
