import { readFileSync } from 'node:fs';
import path from 'node:path';

import { layoutVrmFrame, VRM_REACTIONS } from '../shared/mascot-vrm';

const html = readFileSync(path.join(__dirname, 'mascot.html'), 'utf-8');
const program = html.split('<script>')[1].split('</script>')[0];

function setupOverlay(hasSkills = false) {
  let onInit: (data: object) => void;
  let onRenderAllowed: (allowed: boolean) => void;
  let onSetModel: (id: string) => void;
  let onLoss: () => void;
  const modelLoaded = jest.fn();
  const avatar = {
    dispose: jest.fn(),
    resize: jest.fn(),
    setAvailable: jest.fn(),
    setReduced: jest.fn(),
    react: jest.fn(),
  };
  const mount = jest.fn(async (_, _manifest, _bytes, loss: () => void) => {
    onLoss = loss;
    return avatar;
  });
  const mountPuppet = jest.fn(
    async (_canvas, _manifest, _resolve: (file: string) => string) => avatar,
  );
  const skills = {
    react: jest.fn(() => null),
    setReduced: jest.fn(),
    setAvailable: jest.fn(),
    dispose: jest.fn(),
  };
  const mountSkills = jest.fn((_id: string) => skills);
  const trial = {
    id: 'trial',
    kind: 'vrm',
    frames: { idle: 'sandbox.png' },
    size: [200, 450],
    reactions: VRM_REACTIONS,
    camera: {
      padding: 0.25,
      bounds: { rest: [-1, 0, -1, 1, 2, 1], motion: [-2, -1, -1, 2, 3, 1] },
    },
  };
  class TestImage {
    naturalWidth = 200;
    naturalHeight = 450;
    async decode() {}
  }
  const context = { drawImage: jest.fn(), setTransform: jest.fn() };
  const scratchContext = {
    drawImage: jest.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) }),
  };
  const getContext = jest.spyOn(HTMLCanvasElement.prototype, 'getContext');
  const root = document.createElement('div');
  root.innerHTML =
    '<div id="speechBubble"></div><div id="badge"></div><canvas id="canvas"></canvas>';
  document.body.append(root);
  getContext.mockImplementation(function (this: HTMLCanvasElement) {
    return (this.id === 'canvas'
      ? context
      : scratchContext) as unknown as ReturnType<
      HTMLCanvasElement['getContext']
    >;
  });
  const originalAppend = document.head.append.bind(document.head);
  const scripts: string[] = [];
  jest.spyOn(document.head, 'append').mockImplementation((element) => {
    if (element instanceof HTMLScriptElement) {
      scripts.push(element.getAttribute('src'));
      element.dispatchEvent(new Event('load'));
      return;
    }
    originalAppend(element);
  });
  const on = jest.fn();
  const bridge = {
    hasSkills,
    rigs: { trial, puppet: { ...trial, id: 'puppet', kind: 'puppet' } },
    layoutVrmFrame,
    readVrm: jest.fn(async () => new Uint8Array([0])),
    onInit: (callback) => {
      onInit = callback;
    },
    onRenderAllowed: (callback) => {
      onRenderAllowed = callback;
    },
    onSetModel: (callback) => {
      onSetModel = callback;
    },
    onSetScale: on,
    onSetBadgeY: on,
    onSetBadgeCount: on,
    onResize: on,
    onNotify: on,
    onPlayMotion: on,
    modelLoaded,
  };
  type Callback = EventListenerOrEventListenerObject;
  const listeners: [EventTarget, string, Callback][] = [];
  for (const target of [document, window]) {
    const add = target.addEventListener.bind(target);
    jest
      .spyOn(target, 'addEventListener')
      .mockImplementation((event, callback, options) => {
        listeners.push([target, event, callback]);
        add(event, callback, options);
      });
  }

  const pixi = {
    Application: jest.fn(() => {
      throw new Error('No WebGL');
    }),
  };
  Function(
    'window',
    'document',
    'PIXI',
    'Image',
    'devicePixelRatio',
    program,
  )(
    {
      gitchanMascot: bridge,
      GitChan3D: { mount },
      GitChanPuppet: { mount: mountPuppet },
      GitChanSkills: { mount: mountSkills },
      addEventListener: window.addEventListener.bind(window),
    },
    document,
    pixi,
    TestImage,
    1,
  );

  return {
    init: (lowPower = false) =>
      onInit({ model: 'trial', lowPower, renderAllowed: true }),
    onRenderAllowed: (allowed: boolean) => onRenderAllowed(allowed),
    contextLoss: () => onLoss(),
    select: (id: string) => onSetModel(id),
    avatar,
    scripts,
    mount,
    mountPuppet,
    skills,
    mountSkills,
    modelLoaded,
    pixi,
    context,
    cleanup() {
      root.remove();
      for (const [target, event, callback] of listeners) {
        target.removeEventListener(event, callback);
      }
      jest.restoreAllMocks();
    },
  };
}

async function settle() {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve();
  }
}

describe('mascot renderer switching', () => {
  let overlay: ReturnType<typeof setupOverlay>;
  beforeEach(() => {
    overlay = setupOverlay();
  });
  afterEach(() => {
    overlay.cleanup();
  });

  it('loads the standalone renderer on demand and disposes it before falling back', async () => {
    expect(overlay.scripts).toEqual([]);
    overlay.init();
    await settle();
    expect(overlay.scripts).toEqual(['./mascot-3d-renderer.js']);
    expect(overlay.modelLoaded).toHaveBeenLastCalledWith('trial', true);
    expect(overlay.avatar.dispose).not.toHaveBeenCalled();
    overlay.onRenderAllowed(false);
    expect(overlay.avatar.setAvailable).toHaveBeenLastCalledWith(false);
    overlay.contextLoss();
    await settle();
    expect(overlay.avatar.dispose).toHaveBeenCalledTimes(1);
    expect(overlay.pixi.Application).not.toHaveBeenCalled();
    expect(overlay.avatar.dispose.mock.invocationCallOrder[0]).toBeLessThan(
      overlay.context.drawImage.mock.invocationCallOrder[0],
    );
    expect(overlay.context.drawImage).toHaveBeenCalledTimes(1);
    expect(overlay.modelLoaded).toHaveBeenLastCalledWith('trial', true);
  });

  it('loads the drawing renderer for a layered drawing', async () => {
    overlay.select('puppet');
    await settle();
    expect(overlay.scripts).toEqual(['./mascot-puppet-renderer.js']);
    expect(overlay.modelLoaded).toHaveBeenLastCalledWith('puppet', true);
    const resolve = overlay.mountPuppet.mock.calls[0][2];
    expect(resolve('layer-body.webp')).toBe(
      '../assets/mascots/puppet/layer-body.webp',
    );
  });

  it('uses the fallback without requesting the chunk when low power is enabled', async () => {
    overlay.init(true);
    await settle();
    expect(overlay.scripts).toEqual([]);
    expect(overlay.mount).not.toHaveBeenCalled();
    expect(overlay.context.drawImage).toHaveBeenCalledTimes(1);
    expect(overlay.modelLoaded).toHaveBeenLastCalledWith('trial', true);
  });

  it('falls back when WebGL2 creation fails', async () => {
    overlay.mount.mockRejectedValueOnce(new Error('No WebGL2'));
    overlay.init();
    await settle();
    expect(overlay.context.drawImage).toHaveBeenCalledTimes(1);
    expect(overlay.modelLoaded).toHaveBeenLastCalledWith('trial', true);
  });

  describe('with skills', () => {
    beforeEach(() => {
      overlay.cleanup();
      overlay = setupOverlay(true);
    });

    it('adds the skill of a 3D mascot and removes it for a layered drawing', async () => {
      overlay.init();
      await settle();
      expect(overlay.mountSkills.mock.calls[0][0]).toBe('trial');
      expect(overlay.skills.setAvailable).toHaveBeenLastCalledWith(true);
      overlay.select('puppet');
      await settle();
      expect(overlay.skills.dispose).toHaveBeenCalledTimes(1);
      expect(overlay.mountSkills).toHaveBeenCalledTimes(1);
    });

    it('adds no skill in low power mode', async () => {
      overlay.init(true);
      await settle();
      expect(overlay.scripts).toEqual([]);
      expect(overlay.mountSkills).not.toHaveBeenCalled();
    });

    it('keeps the mascot when a skill cannot be drawn', async () => {
      overlay.mountSkills.mockImplementationOnce(() => {
        throw new Error('No shader');
      });
      overlay.init();
      await settle();
      expect(overlay.modelLoaded).toHaveBeenLastCalledWith('trial', true);
      expect(overlay.avatar.dispose).not.toHaveBeenCalled();
    });
  });
});
