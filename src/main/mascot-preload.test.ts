import { MASCOT_ILLUSTRATIONS } from '../shared/constants';
import { EVENTS } from '../shared/events';

const exposeInMainWorldMock = jest.fn();
const sendMock = jest.fn();
const onMock = jest.fn();

jest.mock('electron', () => ({
  contextBridge: {
    exposeInMainWorld: (...a: unknown[]) => exposeInMainWorldMock(...a),
  },
  ipcRenderer: {
    send: (...a: unknown[]) => sendMock(...a),
    on: (...a: unknown[]) => onMock(...a),
  },
}));

type MascotBridge = {
  illustratedModels: string[];
  motion: {
    plan: (kind: string, context: unknown) => { effect: string | null };
    sampleEffect: (
      effect: string,
      elapsedMs: number,
      amplitude: number,
    ) => { done: boolean };
    sampleIdle: (timeMs: number, reducedMotion: boolean) => { y: number };
    combine: (
      a: Record<string, number>,
      b: Record<string, number>,
    ) => Record<string, number>;
  };
  layout: {
    margin: number;
    place: (
      box: Record<string, number> | null,
      authored: { scale: number; anchorX: number; windowWidth: number },
    ) => { scale: number; centerX: number };
    rig: (
      pose: Record<string, number>,
      frame: Record<string, number>,
    ) => Record<string, number>;
  };
  openContextMenu: (react?: boolean) => void;
  onPlayMotion: (callback: (kind: string) => void) => void;
};

describe('main/mascot-preload', () => {
  let bridge: MascotBridge;

  beforeAll(() => {
    jest.isolateModules(() => {
      require('./mascot-preload');
    });

    const [name, api] = exposeInMainWorldMock.mock.calls[0];
    expect(name).toBe('gitchanMascot');
    bridge = api;
  });

  beforeEach(() => {
    sendMock.mockClear();
    onMock.mockClear();
  });

  it('lists every illustrated mascot for the page', () => {
    expect(bridge.illustratedModels).toEqual(Object.keys(MASCOT_ILLUSTRATIONS));
    expect(bridge.illustratedModels).toHaveLength(15);
  });

  it('tells the main process whether a right click should react', () => {
    bridge.openContextMenu(true);
    bridge.openContextMenu(false);
    bridge.openContextMenu();

    expect(sendMock.mock.calls).toEqual([
      [EVENTS.MASCOT_WIN_CONTEXT_MENU, { react: true }],
      [EVENTS.MASCOT_WIN_CONTEXT_MENU, { react: false }],
      [EVENTS.MASCOT_WIN_CONTEXT_MENU, { react: false }],
    ]);
  });

  it('forwards motion requests from the main process', () => {
    const callback = jest.fn();
    bridge.onPlayMotion(callback);

    const [channel, listener] = onMock.mock.calls[0];
    expect(channel).toBe(EVENTS.MASCOT_WIN_PLAY_MOTION);

    listener(null, 'rightClick');
    expect(callback).toHaveBeenCalledWith('rightClick');
  });

  it('exposes the motion rules to the page', () => {
    expect(bridge.motion.plan('tap', { live2dGroups: null }).effect).toBe(
      'squash',
    );
    expect(
      bridge.motion.plan('rightClick', { live2dGroups: { Idle: 6 } }).effect,
    ).toBe('startle');
    expect(bridge.motion.sampleEffect('squash', 10_000, 1).done).toBe(true);
    expect(bridge.motion.sampleIdle(800, false).y).toBeLessThan(0);
    expect(
      bridge.motion.combine(
        { x: 1, y: 0, scaleX: 1, scaleY: 1, rotation: 0, spin: 0 },
        { x: 2, y: 0, scaleX: 1, scaleY: 1, rotation: 0, spin: 0 },
      ).x,
    ).toBe(3);
  });

  it('exposes the layout rules to the page', () => {
    const authored = { scale: 0.25, anchorX: 100, windowWidth: 200 };

    expect(bridge.layout.margin).toBe(6);
    expect(bridge.layout.place(null, authored)).toEqual({
      scale: 0.25,
      centerX: 0,
    });
    expect(
      bridge.layout.place(
        { left: 362, top: -1091, right: 1295, bottom: 1352 },
        authored,
      ).centerX,
    ).toBeCloseTo(828.5);
    expect(
      bridge.layout.rig(
        { x: 0, y: -10, scaleX: 1, scaleY: 1, rotation: 0, spin: 0 },
        {
          baseX: 100,
          baseY: 286,
          unit: 1,
          turnCenterX: 0,
          turnCenterY: -60,
          turnHalfWidth: 55,
          turnHalfHeight: 60,
          windowWidth: 200,
          windowHeight: 450,
        },
      ),
    ).toEqual({
      x: 100,
      y: 276,
      pivotX: 0,
      pivotY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
    });
  });
});
