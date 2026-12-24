import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { resolveMascotModel, rosterForEdition } from './constants';
import {
  MASCOT_RIGS,
  reactionExpression,
  sampleRigExpression,
} from './mascot-rigs';

const {
  loadManifest,
  loadRigs,
  manifestFiles,
  readEdition,
} = require('../../config/mascot-edition');

describe('mascot rig manifests', () => {
  it('loads the personal rigs from their local manifests', () => {
    expect(Object.keys(loadRigs('personal'))).toEqual([
      'aria',
      'biscuit',
      'bori',
      'byte',
      'coral',
      'dot',
      'fluffle',
      'fold',
      'frost',
      'iorika',
      'kitsu',
      'kopina',
      'luabel',
      'lumi',
      'mira',
      'momo',
      'nanose',
      'nari',
      'nerio',
      'nova',
      'nugget',
      'penny',
      'pixelin',
      'prismlin',
      'rook',
      'ryu',
      'seiron',
      'stella',
      'sunny',
      'tofu',
      'vesper',
      'vexa',
      'violne',
      'yuzu',
    ]);
    const manifest = loadManifest(path.resolve('assets/mascots/lumi'));
    expect(manifest).toEqual(MASCOT_RIGS.lumi);
    expect(manifest.parts.filter((part) => part.sway)).toHaveLength(2);
    expect(manifest.frames).toMatchObject({ review: 'pose-review.webp' });
    expect(manifestFiles(manifest)).toContain('pose-review.webp');
    const sunny = loadRigs('personal').sunny;
    expect(sunny.frames).toMatchObject({
      idle: 'pose-idle.webp',
      blink: 'pose-blink.webp',
    });
    expect(manifestFiles(sunny)).toContain('pose-blink.webp');
    expect(sunny.parts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          overFrame: true,
          animations: { idle: 'bob' },
        }),
      ]),
    );
  });

  it.each([
    'coral',
    'nova',
    'rook',
    'stella',
    'vesper',
    'yuzu',
  ])('ships %s with personal-only art and all catalog reactions', (id) => {
    const manifest = loadManifest(path.resolve('assets/mascots', id));
    const roster = rosterForEdition('personal');
    expect(Object.keys(roster)).toHaveLength(55);
    expect(manifest).toMatchObject({
      license: 'L2-draft',
      builds: ['personal'],
      frames: {
        tap: 'pose-tap.webp',
        mention: 'pose-tap.webp',
        review: 'pose-review.webp',
        pullRequest: 'pose-pull-request.webp',
        random: 'pose-pull-request.webp',
        notification: 'pose-notification.webp',
        startle: 'pose-startle.webp',
      },
    });
    expect(Object.keys(manifest.poseRegions).sort()).toEqual(
      Object.keys(manifest.frames).sort(),
    );
    const tapBottom = Math.max(
      ...manifest.poseRegions.tap.bounds.map((box) => box[3]),
    );
    expect(tapBottom).toBeLessThan(manifest.size[1] * 0.75);
    expect(manifest.parts.filter((part) => part.poseLayer)).toHaveLength(1);
    expect(manifest.parts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          image: 'body.webp',
          expressions: { blink: 'body-blink.webp' },
        }),
        expect.objectContaining({
          overFrame: true,
          expressions: { mention: 'signal-mention.webp' },
        }),
        expect.objectContaining({
          overFrame: true,
          expressions: { random: 'signal-random.webp' },
        }),
      ]),
    );
    expect(resolveMascotModel(id, 'personal')).toBe(id);
    expect(resolveMascotModel(id, 'company')).toBe('hoot');
  });

  it.each([
    'aria',
    'biscuit',
    'fluffle',
    'fold',
    'kitsu',
  ])('includes %s only in the personal edition', (id) => {
    const manifest = loadManifest(path.resolve('assets/mascots', id));
    expect(manifest).toMatchObject({
      license: 'L2-draft',
      builds: ['personal'],
      frames: {
        tap: 'pose-tap.webp',
        mention: 'pose-tap.webp',
        review: 'pose-review.webp',
        pullRequest: 'pose-pull-request.webp',
        random: 'pose-pull-request.webp',
        notification: 'pose-notification.webp',
        startle: 'pose-startle.webp',
      },
    });
    expect(Object.keys(manifest.poseRegions).sort()).toEqual([
      'mention',
      'notification',
      'pullRequest',
      'random',
      'review',
      'startle',
      'tap',
    ]);
    expect(
      manifest.parts.filter((part: { poseLayer?: boolean }) => part.poseLayer),
    ).toHaveLength(1);
    expect(resolveMascotModel(id, 'personal')).toBe(id);
    expect(resolveMascotModel(id, 'company')).toBe('hoot');
  });

  it.each([
    'mira',
    'penny',
    'tofu',
  ])('packages the registered baked frames for %s in the personal edition', (id) => {
    const manifest = loadManifest(path.resolve('assets/mascots', id));
    expect(manifest).toMatchObject({
      builds: ['personal'],
      license: 'L2-draft',
      frames: {
        idle: 'body.webp',
        blink: 'body-blink.webp',
        tap: 'pose-tap.webp',
        review: 'pose-review.webp',
        notification: 'pose-notification.webp',
        startle: 'pose-startle.webp',
        pullRequest: 'pose-pull-request.webp',
        mention: 'pose-tap.webp',
        random: 'pose-pull-request.webp',
      },
    });
    expect(Object.keys(manifest.poseRegions)).toHaveLength(
      id === 'mira' ? 8 : 7,
    );
    if (id === 'mira') {
      expect(manifest).toMatchObject({
        idleStretch: true,
        frames: { idleStretch: 'pose-idle-stretch.webp' },
      });
    }
    expect(
      manifest.parts.filter((part: { poseLayer?: boolean }) => part.poseLayer),
    ).toHaveLength(1);
    expect(resolveMascotModel(id, 'personal')).toBe(id);
    expect(resolveMascotModel(id, 'company')).toBe('hoot');
  });

  it('packages the short yawn and fold frames and Aria’s registered blink', () => {
    const personal = loadRigs('personal');
    expect(personal.fluffle.introFrames.tap).toEqual({
      image: 'pose-yawn.webp',
      durationMs: 260,
    });
    expect(personal.fold.introFrames.notification).toEqual({
      image: 'pose-folding.webp',
      durationMs: 250,
    });
    expect(manifestFiles(personal.fluffle)).toContain('pose-yawn.webp');
    expect(manifestFiles(personal.fold)).toContain('pose-folding.webp');
    expect(personal.aria.frames).toMatchObject({
      idle: 'body.webp',
      blink: 'body-blink.webp',
    });
  });

  it('packages Penny’s registered letter and walking sequences', () => {
    const personal = loadRigs('personal');
    const penny = personal.penny;
    const letter = penny.introFrames.pullRequest;
    const walk = penny.introFrames.notification;
    expect(letter.map(({ image }) => image)).toEqual([
      'pose-letter-reach.webp',
      'pose-letter-withdraw.webp',
      'pose-letter-lift.webp',
      'pose-letter-wave.webp',
      'pose-letter-lift.webp',
      'pose-letter-wave.webp',
    ]);
    expect(walk.map(({ image }) => image)).toEqual([
      'pose-notification.webp',
      'pose-walk-settle.webp',
      'pose-walk-left.webp',
      'pose-notification.webp',
      'pose-walk-settle.webp',
    ]);
    const files = manifestFiles(penny);
    for (const frames of [letter, walk]) {
      expect(frames.reduce((ms, { durationMs }) => ms + durationMs, 0)).toBe(
        900,
      );
      for (const { image } of frames) {
        expect(files).toContain(image);
      }
    }
    expect(loadRigs('company').penny).toBeUndefined();
  });

  it('keeps Nova’s star orbit active for both frames that show it', () => {
    expect(MASCOT_RIGS.nova.parts).toContainEqual(
      expect.objectContaining({
        overFrame: true,
        expressions: {
          pullRequest: 'orbiting-star.webp',
          random: 'orbiting-star.webp',
        },
        animations: { pullRequest: 'orbit', random: 'orbit' },
      }),
    );
  });

  it('accepts baked full frame variants and rejects unapproved company art', () => {
    const temp = fs.mkdtempSync(
      path.join(os.tmpdir(), 'gitchan-rig-manifest-'),
    );
    const model = path.join(temp, 'baked');
    try {
      fs.mkdirSync(model);
      const files = ['neutral.webp', 'blink.webp'];
      for (const file of files) {
        fs.copyFileSync(
          path.resolve('assets/mascots/dot/body.webp'),
          path.join(model, file),
        );
      }
      const manifest = {
        id: 'baked',
        name: 'Baked',
        license: 'L3',
        builds: ['company'],
        preview: 'neutral.webp',
        size: [600, 900],
        parts: [
          {
            image: 'neutral.webp',
            origin: [0, 0],
            pivot: [300, 450],
            order: 0,
            expressions: { blink: 'blink.webp' },
          },
        ],
      };
      const write = () =>
        fs.writeFileSync(
          path.join(model, 'manifest.json'),
          JSON.stringify(manifest),
        );
      write();
      expect(loadManifest(model)).toEqual(manifest);
      manifest.license = 'L2-draft';
      write();
      expect(() => loadManifest(model)).toThrow(
        'Invalid mascot manifest: baked',
      );
      manifest.license = 'L3';
      const unsafeFrame = { ...manifest, frames: { tap: '../neutral.webp' } };
      fs.writeFileSync(
        path.join(model, 'manifest.json'),
        JSON.stringify(unsafeFrame),
      );
      expect(() => loadManifest(model)).toThrow(
        'Invalid mascot manifest: baked',
      );
      manifest.parts[0].image = '../neutral.webp';
      write();
      expect(() => loadManifest(model)).toThrow(
        'Invalid mascot manifest: baked',
      );
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });

  it('filters personal art and supplies the appropriate fallback', () => {
    expect(Object.keys(loadRigs('company'))).toEqual([]);
    expect(Object.keys(rosterForEdition('company'))).toHaveLength(15);
    expect(rosterForEdition('company').sprout.license).toBe('unverified');
    expect(resolveMascotModel('lumi', 'personal')).toBe('lumi');
    expect(resolveMascotModel('lumi', 'company')).toBe('hoot');
    expect(resolveMascotModel('hiyori', 'company')).toBe('hoot');
    expect(resolveMascotModel('hoot', 'company')).toBe('hoot');
    expect(resolveMascotModel('__proto__', 'personal')).toBe('hiyori');
    expect(() => readEdition('typo')).toThrow('Unknown GitChan edition');
  });
});

describe('mascot rig expressions', () => {
  it('prioritizes the reason over the pull request subject', () => {
    expect(
      reactionExpression('notification', 'review_requested', 'PullRequest'),
    ).toBe('review');
    expect(reactionExpression('notification', 'mention', 'PullRequest')).toBe(
      'mention',
    );
    expect(reactionExpression('notification', 'team_mention')).toBe('mention');
    expect(
      reactionExpression('notification', 'subscribed', 'PullRequest'),
    ).toBe('pullRequest');
    expect(reactionExpression('notification', 'multiple')).toBe('notification');
    expect(reactionExpression('notification', '__proto__')).toBe(
      'notification',
    );
    expect(reactionExpression('rightClick')).toBe('startle');
    expect(reactionExpression('tap')).toBe('tap');
    expect(reactionExpression('random')).toBe('random');
  });

  it('blinks for 140 ms every 4.2 s and suppresses idle blinks with reduced motion', () => {
    expect(sampleRigExpression(4059, false)).toBe('idle');
    expect(sampleRigExpression(4060, false)).toBe('blink');
    expect(sampleRigExpression(4199, false)).toBe('blink');
    expect(sampleRigExpression(4200, false)).toBe('idle');
    expect(sampleRigExpression(8260, false)).toBe('blink');
    expect(sampleRigExpression(8260, true)).toBe('idle');
  });

  it('samples a periodic idle stretch on rigs that opt in', () => {
    expect(sampleRigExpression(17999, false, undefined, true)).toBe('idle');
    expect(sampleRigExpression(18000, false, undefined, true)).toBe(
      'idleStretch',
    );
    expect(sampleRigExpression(19199, false, undefined, true)).toBe(
      'idleStretch',
    );
    expect(sampleRigExpression(19200, false, undefined, true)).toBe('idle');
    expect(sampleRigExpression(39000, false, undefined, true)).toBe(
      'idleStretch',
    );
    expect(sampleRigExpression(18000, true, undefined, true)).toBe('idle');
    expect(sampleRigExpression(18000, false)).toBe('idle');
    const reaction = { expression: 'tap', untilMs: 18100 } as const;
    expect(sampleRigExpression(18000, false, reaction, true)).toBe('tap');
    expect(sampleRigExpression(18100, false, reaction, true)).toBe(
      'idleStretch',
    );
  });

  it('holds a reaction over an idle blink until the timer expires', () => {
    const reaction = { expression: 'tap', untilMs: 4100 } as const;
    expect(sampleRigExpression(4099, false, reaction)).toBe('tap');
    expect(sampleRigExpression(4099, true, reaction)).toBe('tap');
    expect(sampleRigExpression(4100, false, reaction)).toBe('blink');
    expect(sampleRigExpression(4100, true, reaction)).toBe('idle');
  });
});
