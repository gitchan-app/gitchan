import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

import { loadManifest } from '../../config/mascot-edition';
import { verifyVrm } from '../../config/verify-vrm.cjs';
import { inspectVrm } from '../../config/vrm-metadata.cjs';
import { resolveMascotModel, rosterForEdition } from './constants';
import { MASCOT_RIGS, reactionExpression } from './mascot-rigs';
import {
  createVrmClock,
  type IVrmManifest,
  layoutVrmArtwork,
  layoutVrmFrame,
  resolveVrmExpression,
  VRM_REACTION_FPS,
  VRM_REACTIONS,
} from './mascot-vrm';

function fixture(extensions: object, extra: object = {}) {
  const json = Buffer.from(
    JSON.stringify({ asset: { version: '2.0' }, extensions, ...extra }),
  );
  const length = Math.ceil(json.length / 4) * 4;
  const bytes = Buffer.alloc(20 + length, 0x20);
  bytes.write('glTF');
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(length, 12);
  bytes.write('JSON', 16);
  json.copy(bytes, 20);
  return bytes;
}

const modern = {
  specVersion: '1.0',
  meta: {
    name: 'Fixture',
    authors: ['GitChan'],
    licenseUrl: 'https://vrm.dev/licenses/1.0/',
    allowRedistribution: true,
    commercialUsage: 'personalNonProfit',
    modification: 'allowModificationRedistribution',
    avatarPermission: 'everyone',
  },
};

const legacy = {
  meta: {
    author: 'GitChan',
    allowedUserName: 'Everyone',
    commercialUssageName: 'Allow',
    licenseName: 'CC0',
  },
};

describe('VRM asset validation', () => {
  it('reads both metadata versions from synthetic GLBs', () => {
    expect(inspectVrm(fixture({ VRMC_vrm: modern }))).toMatchObject({
      version: '1.0',
      avatar: 'everyone',
      commercial: 'personalNonProfit',
      modification: 'allowModificationRedistribution',
    });
    expect(inspectVrm(fixture({ VRM: legacy }))).toMatchObject({
      version: '0.x',
      avatar: 'Everyone',
      commercial: 'Allow',
      modification: 'CC0',
    });
  });

  it('rejects distribution restrictions, malformed envelopes and external assets', () => {
    for (const allowRedistribution of [false, undefined]) {
      expect(() =>
        inspectVrm(
          fixture({
            VRMC_vrm: {
              ...modern,
              meta: { ...modern.meta, allowRedistribution },
            },
          }),
        ),
      ).toThrow(/redistribution/);
    }
    expect(() =>
      inspectVrm(
        fixture({
          VRM: {
            meta: { ...legacy.meta, licenseName: 'Redistribution_Prohibited' },
          },
        }),
      ),
    ).toThrow(/redistribution/);
    expect(() =>
      inspectVrm(fixture({ VRMC_vrm: modern }).subarray(0, 24)),
    ).toThrow(/header/);
    expect(() =>
      inspectVrm(
        fixture(
          { VRMC_vrm: modern },
          { buffers: [{ uri: 'https://example.invalid/model.bin' }] },
        ),
      ),
    ).toThrow(/embed/);
  });

  it('binds approved metadata to the file digest', () => {
    const bytes = fixture({ VRMC_vrm: modern });
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    expect(verifyVrm(bytes, { id: 'fixture', sha256 }).version).toBe('1.0');
    expect(() => verifyVrm(bytes, { id: 'fixture', sha256: 'stale' })).toThrow(
      /hash/,
    );
  });

  it('exposes an approved roster entry only in personal and resolves company to Hoot', () => {
    MASCOT_RIGS['vrm-fixture'] = {
      id: 'vrm-fixture',
      name: 'Fixture',
      kind: 'vrm',
      license: 'L3',
      builds: ['personal'],
      credit: 'GitChan',
      size: [200, 450],
      parts: [],
      preview: 'idle.webp',
      model: 'fixture.vrm',
      sha256: '0'.repeat(64),
      frames: Object.fromEntries(
        Object.keys(VRM_REACTIONS).map((key) => [key, 'idle.webp']),
      ) as IVrmManifest['frames'],
      reactions: VRM_REACTIONS,
      camera: { padding: 0.25 },
      lighting: { ambient: 2, key: 2 },
    };
    try {
      expect(rosterForEdition('personal')['vrm-fixture']).toMatchObject({
        kind: 'vrm',
        credit: 'GitChan',
      });
      expect(rosterForEdition('company')).not.toHaveProperty('vrm-fixture');
      expect(resolveMascotModel('vrm-fixture', 'company')).toBe('hoot');
    } finally {
      Reflect.deleteProperty(MASCOT_RIGS, 'vrm-fixture');
    }
  });

  it('rejects a VRM manifest that opts into the company edition', async () => {
    const { mkdirSync, mkdtempSync, writeFileSync, rmSync } = await import(
      'node:fs'
    );
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const root = mkdtempSync(join(tmpdir(), 'gitchan-fixture-'));
    const directory = join(root, 'fixture');
    mkdirSync(directory);
    try {
      writeFileSync(
        join(directory, 'manifest.json'),
        JSON.stringify({
          id: 'fixture',
          name: 'Fixture',
          kind: 'vrm',
          license: 'L3',
          builds: ['personal', 'company'],
          size: [10, 10],
          preview: 'idle.webp',
          parts: [
            { image: 'idle.webp', origin: [0, 0], pivot: [0, 0], order: 0 },
          ],
        }),
      );
      expect(() => loadManifest(directory)).toThrow(/Invalid VRM manifest/);
    } finally {
      rmSync(root, { recursive: true });
    }
  });
});

describe('VRM frame scheduling and events', () => {
  afterEach(() => jest.restoreAllMocks());

  it('switches rates and cancels renders when hidden, then resumes with a capped delta', () => {
    let next = 0;
    const callbacks = new Map<number, FrameRequestCallback>();
    jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation((callback) => {
        callbacks.set(++next, callback);
        return next;
      });
    jest.spyOn(global, 'cancelAnimationFrame').mockImplementation((id) => {
      callbacks.delete(id);
    });
    function step(at: number) {
      const snapshot = [...callbacks.values()];
      callbacks.clear();
      for (const cb of snapshot) {
        cb(at);
      }
    }
    const draws = jest.fn();
    const clock = createVrmClock(draws);
    clock.setActive(true);
    for (const time of [0, 17, 33, 50, 67]) {
      step(time);
    }
    expect(draws).toHaveBeenCalledTimes(2);
    clock.setRate(VRM_REACTION_FPS);
    step(100);
    expect(draws).toHaveBeenCalledTimes(3);
    clock.setActive(false);
    step(5000);
    expect(draws).toHaveBeenCalledTimes(3);
    expect(callbacks.size).toBe(0);
    clock.setActive(true);
    step(5020);
    expect(draws).toHaveBeenLastCalledWith(5020, 0.05);
    clock.setActive(false);
  });

  it.each([
    ['tap', undefined, undefined, 'happy', 'nod'],
    ['notification', 'review_requested', 'PullRequest', 'relaxed', 'nod'],
    ['notification', 'mention', 'Issue', 'surprised', 'lean'],
    ['notification', 'subscribed', 'PullRequest', 'happy', 'wave'],
    ['notification', 'subscribed', 'Issue', 'aa', 'raiseHand'],
    ['random', undefined, undefined, 'happy', 'lean'],
    ['rightClick', undefined, undefined, 'angry', 'raiseHand'],
    ['idle', undefined, undefined, null, 'rest'],
  ])('maps %s %s %s to its expression and pose', (kind, reason, subject, expression, pose) => {
    const event =
      kind === 'rightClick' ? kind : reactionExpression(kind, reason, subject);
    expect(VRM_REACTIONS[event]).toEqual({
      expression,
      pose,
    });
  });
});

describe('VRM artwork sizing', () => {
  it('maps a capped reference frame to the live motion center and foot line', () => {
    const camera: IVrmManifest['camera'] = {
      padding: 0.25,
      bounds: { rest: [-1, 0, -1, 1, 2, 1], motion: [-2, 0, -1, 2, 3, 1] },
    };
    expect(layoutVrmFrame(200, 450, 100, camera)).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 450,
    });
    const small = layoutVrmFrame(100, 225, 150, camera);
    const ratio = 92 / 192;
    expect(small.x + small.width / 2).toBeCloseTo(50);
    expect(small.width).toBeCloseTo(200 * ratio);
    expect(small.y + 418.5 * ratio).toBeCloseTo(209.25);
  });

  it.each([
    [50, 50, 100],
    [50, 100, 200],
    [50, 150, 217],
    [100, 50, 100],
    [100, 100, 200],
    [100, 150, 300],
    [150, 50, 100],
    [150, 100, 200],
    [150, 150, 300],
  ])('at window %i and character %i draws %ipx inside the margins', (window, scale, expected) => {
    const height = (450 * window) / 100;
    const { factor, bottom } = layoutVrmArtwork(
      (200 * window) / 100,
      height,
      scale,
      74,
      200,
    );
    expect(200 * factor).toBeCloseTo(expected);
    expect(bottom - 200 * factor).toBeGreaterThanOrEqual(4);
    expect(bottom).toBeLessThanOrEqual(height - 4);
  });

  it('fits wide artwork to the side margins', () => {
    const { factor } = layoutVrmArtwork(100, 450, 150, 100, 100);
    expect(factor).toBe(0.92);
  });
});

describe('VRM expressions', () => {
  it('prefers a VRM 1.0 preset, then the 0.x preset, then case-insensitive custom names', () => {
    const tap = VRM_REACTIONS.tap;
    expect(resolveVrmExpression(tap, ['Happy', 'joy', 'happy'])).toBe('happy');
    expect(resolveVrmExpression(tap, ['Happy', 'joy'])).toBe('joy');
    expect(resolveVrmExpression(tap, ['Happy'])).toBe('Happy');
    expect(resolveVrmExpression(VRM_REACTIONS.mention, ['Surprised'])).toBe(
      'Surprised',
    );
  });

  it('resolves the exact name registered by the VRM 0.x expression loader', () => {
    const bytes = fixture(
      {
        VRM: {
          ...legacy,
          blendShapeMaster: {
            blendShapeGroups: [
              { name: 'Surprised', presetName: 'unknown' },
              { name: 'Joy', presetName: 'joy' },
            ],
          },
        },
      },
      { scenes: [{ nodes: [] }], scene: 0 },
    );
    const script = `
      import { VRMExpressionLoaderPlugin } from '@pixiv/three-vrm';
      import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
      const loader = new GLTFLoader().register(parser => new VRMExpressionLoaderPlugin(parser));
      const data = Uint8Array.from(Buffer.from(process.argv[1], 'base64'));
      const asset = await loader.parseAsync(data.buffer, '');
      console.log(JSON.stringify(Object.keys(asset.userData.vrmExpressionManager.expressionMap)));
    `;
    const names = JSON.parse(
      execFileSync(
        process.execPath,
        ['--input-type=module', '-e', script, bytes.toString('base64')],
        { encoding: 'utf-8' },
      ),
    );
    expect(resolveVrmExpression(VRM_REACTIONS.mention, names)).toBe(
      'Surprised',
    );
    expect(resolveVrmExpression(VRM_REACTIONS.tap, names)).toBe('happy');
  });

  it('uses the model override when present and falls through when absent', () => {
    const entry = { ...VRM_REACTIONS.mention, name: 'Extra' };
    expect(resolveVrmExpression(entry, ['Surprised', 'extra'])).toBe('extra');
    expect(resolveVrmExpression(entry, ['aa', 'happy'])).toBe('aa');
    expect(resolveVrmExpression(entry, ['Other'])).toBeNull();
    expect(resolveVrmExpression(VRM_REACTIONS.idle, ['happy'])).toBeNull();
  });
});
