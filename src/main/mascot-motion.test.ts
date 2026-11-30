import fs from 'node:fs';
import path from 'node:path';

import {
  MASCOT_ILLUSTRATIONS,
  MASCOT_LIVE2D_MODELS,
  MASCOT_MODELS,
  type MascotModelId,
} from '../shared/constants';

import {
  combinePoses,
  findReactionGroup,
  getMascotEffectDuration,
  IDLE_BREATH_PERIOD_MS,
  IDLE_SWAY_PERIOD_MS,
  isMascotMotionKind,
  LIVE2D_FALLBACK_AMPLITUDE,
  LIVE2D_OVERLAY_AMPLITUDE,
  MASCOT_EFFECTS,
  MASCOT_MOTION_KINDS,
  type MascotEffectId,
  planMascotMotion,
  REDUCED_MOTION_AMPLITUDE,
  REST_POSE,
  sampleIdlePose,
  sampleMascotEffect,
} from './mascot-motion';

/** Motion groups of a shipped Live2D model, read from its model3.json. */
function readLive2dGroups(id: string): Record<string, number> {
  const folder = id.charAt(0).toUpperCase() + id.slice(1);
  const file = path.join(
    __dirname,
    '../../assets/live2d',
    folder,
    `${folder}.model3.json`,
  );
  const motions: Record<string, unknown[]> =
    JSON.parse(fs.readFileSync(file, 'utf8')).FileReferences.Motions ?? {};

  return Object.fromEntries(
    Object.entries(motions).map(([group, list]) => [group, list.length]),
  );
}

function groupsFor(id: MascotModelId): Record<string, number> | null {
  return MASCOT_MODELS[id].kind === 'live2d' ? readLive2dGroups(id) : null;
}

/** True when a pose is indistinguishable from rest. A full turn counts as rest. */
const isRest = (pose: typeof REST_POSE) =>
  Math.abs(pose.x) < 0.05 &&
  Math.abs(pose.y) < 0.05 &&
  Math.abs(pose.scaleX - 1) < 0.001 &&
  Math.abs(pose.scaleY - 1) < 0.001 &&
  Math.abs(Math.sin(pose.rotation)) < 0.001 &&
  Math.cos(pose.rotation) > 0 &&
  Math.abs(Math.sin(pose.spin)) < 0.001 &&
  Math.cos(pose.spin) > 0;

/** Largest visible change an effect makes at the given strength. */
function peakChange(effect: MascotEffectId, amplitude: number): number {
  let peak = 0;
  const duration = getMascotEffectDuration(effect);

  for (let t = 0; t < duration; t += 10) {
    const { pose } = sampleMascotEffect(effect, t, amplitude);
    peak = Math.max(
      peak,
      Math.abs(pose.x),
      Math.abs(pose.y),
      Math.abs(pose.scaleX - 1) * 100,
      Math.abs(pose.scaleY - 1) * 100,
      Math.abs(Math.sin(pose.rotation)) * 100,
      Math.abs(Math.sin(pose.spin)) * 100,
    );
  }

  return peak;
}

describe('main/mascot-motion', () => {
  describe('isMascotMotionKind', () => {
    it('accepts the four reactions only', () => {
      for (const kind of MASCOT_MOTION_KINDS) {
        expect(isMascotMotionKind(kind)).toBe(true);
      }

      expect(isMascotMotionKind('idle')).toBe(false);
      expect(isMascotMotionKind('dance')).toBe(false);
      expect(isMascotMotionKind(undefined)).toBe(false);
    });
  });

  describe('shipped Live2D motion groups', () => {
    it('match the groups the motion table relies on', () => {
      expect(
        Object.fromEntries(
          Object.keys(MASCOT_LIVE2D_MODELS).map((id) => [
            id,
            readLive2dGroups(id),
          ]),
        ),
      ).toEqual({
        hiyori: { Idle: 9, TapBody: 1 },
        haru: { Idle: 2, TapBody: 4 },
        mao: { Idle: 2, TapBody: 6 },
        natori: { Idle: 3, TapBody: 5 },
        mark: { Idle: 6 },
        rice: { Idle: 1, TapBody: 3 },
        wanko: { Idle: 3, TapBody: 2 },
      });
    });
  });

  describe('planMascotMotion', () => {
    const ids = Object.keys(MASCOT_MODELS) as MascotModelId[];

    it.each(ids)('gives %s a visible reaction for every motion kind', (id) => {
      for (const kind of MASCOT_MOTION_KINDS) {
        for (const reducedMotion of [false, true]) {
          const plan = planMascotMotion(kind, {
            live2dGroups: groupsFor(id),
            reducedMotion,
          });
          const hasReactionGroup =
            plan.live2dMotion !== null && plan.live2dMotion.group !== 'Idle';
          const hasEffect =
            plan.effect !== null && peakChange(plan.effect, plan.amplitude) > 3;

          expect({ id, kind, visible: hasReactionGroup || hasEffect }).toEqual({
            id,
            kind,
            visible: true,
          });
        }
      }
    });

    describe('illustrated mascots', () => {
      const context = { live2dGroups: null };

      it('map each reaction to its own effect', () => {
        expect(planMascotMotion('tap', context)).toEqual({
          live2dMotion: null,
          effect: 'squash',
          amplitude: 1,
        });
        expect(planMascotMotion('notification', context).effect).toBe(
          'jumpShake',
        );
        expect(planMascotMotion('rightClick', context).effect).toBe('startle');
      });

      it('pick a random variant', () => {
        const effects = [0, 0.4, 0.9].map(
          (value) =>
            planMascotMotion('random', { ...context, random: () => value })
              .effect,
        );

        expect(effects).toEqual(['wiggle', 'spinHop', 'nod']);
      });

      it('tone reactions down and never spin with reduced motion', () => {
        for (const value of [0, 0.4, 0.6, 0.99]) {
          const plan = planMascotMotion('random', {
            ...context,
            reducedMotion: true,
            random: () => value,
          });

          expect(plan.effect).not.toBe('spinHop');
          expect(plan.amplitude).toBe(REDUCED_MOTION_AMPLITUDE);
        }
      });
    });

    describe('Live2D models with a reaction group', () => {
      const live2dGroups = { Idle: 2, TapBody: 4 };

      it('play the tap group alone on tap', () => {
        expect(planMascotMotion('tap', { live2dGroups })).toEqual({
          live2dMotion: { group: 'TapBody' },
          effect: null,
          amplitude: 0,
        });
      });

      it('add a smaller procedural effect for notifications and right clicks', () => {
        expect(planMascotMotion('notification', { live2dGroups })).toEqual({
          live2dMotion: { group: 'TapBody' },
          effect: 'jumpShake',
          amplitude: LIVE2D_OVERLAY_AMPLITUDE,
        });
        expect(planMascotMotion('rightClick', { live2dGroups })).toEqual({
          live2dMotion: { group: 'TapBody' },
          effect: 'startle',
          amplitude: LIVE2D_OVERLAY_AMPLITUDE,
        });
      });

      it('pick a random motion outside the Idle group and never spin', () => {
        const plan = planMascotMotion('random', {
          live2dGroups,
          random: () => 0.99,
        });

        expect(plan.live2dMotion).toEqual({ group: 'TapBody', index: 3 });
        expect(['wiggle', 'nod']).toContain(plan.effect);
      });
    });

    describe('Live2D models without a reaction group', () => {
      const live2dGroups = { Idle: 6 };

      it('force an idle motion and add the full squash on tap', () => {
        expect(planMascotMotion('tap', { live2dGroups })).toEqual({
          live2dMotion: { group: 'Idle' },
          effect: 'squash',
          amplitude: LIVE2D_FALLBACK_AMPLITUDE,
        });
      });

      it('keep every reaction procedural', () => {
        expect(planMascotMotion('notification', { live2dGroups }).effect).toBe(
          'jumpShake',
        );
        expect(planMascotMotion('rightClick', { live2dGroups }).effect).toBe(
          'startle',
        );
      });

      it('pick a random idle motion for the random reaction', () => {
        const plan = planMascotMotion('random', {
          live2dGroups,
          random: () => 0.5,
        });

        expect(plan.live2dMotion).toEqual({ group: 'Idle', index: 3 });
        expect(plan.amplitude).toBe(LIVE2D_FALLBACK_AMPLITUDE);
      });

      it('still react when the model has no motions at all', () => {
        const plan = planMascotMotion('random', { live2dGroups: {} });

        expect(plan.live2dMotion).toBeNull();
        expect(plan.effect).not.toBeNull();
      });
    });
  });

  describe('findReactionGroup', () => {
    it('prefers TapBody, then any other tap group, never Idle', () => {
      expect(findReactionGroup({ Idle: 1, TapBody: 1, TapHead: 1 })).toBe(
        'TapBody',
      );
      expect(findReactionGroup({ Idle: 1, tap_head: 2 })).toBe('tap_head');
      expect(findReactionGroup({ Idle: 3 })).toBeNull();
      expect(findReactionGroup({ TapBody: 0 })).toBeNull();
    });
  });

  describe('sampleMascotEffect', () => {
    const effects = Object.keys(MASCOT_EFFECTS) as MascotEffectId[];

    it.each(effects)('%s starts and ends at rest', (effect) => {
      expect(isRest(sampleMascotEffect(effect, 0).pose)).toBe(true);

      const end = sampleMascotEffect(effect, getMascotEffectDuration(effect));
      expect(end.done).toBe(true);
      expect(end.pose).toEqual(REST_POSE);

      const almostDone = sampleMascotEffect(
        effect,
        getMascotEffectDuration(effect) - 1,
      );
      expect(almostDone.done).toBe(false);
      expect(isRest(almostDone.pose)).toBe(true);
    });

    it.each(effects)('%s visibly moves the mascot', (effect) => {
      expect(peakChange(effect, 1)).toBeGreaterThan(10);
    });

    it('scales offsets, scale changes and rotation with the amplitude', () => {
      const full = sampleMascotEffect('jumpShake', 400, 1).pose;
      const half = sampleMascotEffect('jumpShake', 400, 0.5).pose;

      expect(half.y).toBeCloseTo(full.y / 2);
      expect(half.scaleY - 1).toBeCloseTo((full.scaleY - 1) / 2);
      expect(half.rotation).toBeCloseTo(full.rotation / 2);
    });

    it('keeps a full turn for the spin', () => {
      const pose = sampleMascotEffect('spinHop', 620, 0.5).pose;

      expect(pose.spin).toBeCloseTo(Math.PI * 2, 1);
    });

    it('turns the spin around the middle of the artwork, not the feet', () => {
      const effects = Object.keys(MASCOT_EFFECTS) as MascotEffectId[];
      const duration = getMascotEffectDuration('spinHop');

      for (let t = 0; t < duration; t += 10) {
        expect(
          Math.abs(sampleMascotEffect('spinHop', t).pose.rotation),
        ).toBeLessThan(1e-9);
      }

      for (const effect of effects.filter((id) => id !== 'spinHop')) {
        for (let t = 0; t < getMascotEffectDuration(effect); t += 10) {
          expect(sampleMascotEffect(effect, t).pose.spin).toBe(0);
        }
      }
    });

    it('treats an unknown effect as finished', () => {
      expect(
        sampleMascotEffect('moonwalk' as MascotEffectId, 10).done,
      ).toBeTruthy();
      expect(getMascotEffectDuration('moonwalk' as MascotEffectId)).toBe(0);
    });
  });

  describe('sampleIdlePose', () => {
    it('breathes, floats and sways in a loop', () => {
      const poses = [0, 800, 1600, 2400].map((t) => sampleIdlePose(t));

      expect(new Set(poses.map((pose) => pose.scaleY.toFixed(4))).size).toBe(3);
      expect(Math.min(...poses.map((pose) => pose.y))).toBeLessThan(-3);
      // Both cycles line up again after three breaths and two sways.
      const start = sampleIdlePose(0);
      const loop = sampleIdlePose(IDLE_BREATH_PERIOD_MS * 3);

      for (const key of Object.keys(start) as Array<keyof typeof start>) {
        expect(loop[key]).toBeCloseTo(start[key]);
      }
      expect(sampleIdlePose(IDLE_SWAY_PERIOD_MS / 4).rotation).toBeGreaterThan(
        0,
      );
    });

    it('reduces the idle amplitude with reduced motion', () => {
      const full = sampleIdlePose(800);
      const reduced = sampleIdlePose(800, true);

      expect(Math.abs(reduced.y)).toBeLessThan(Math.abs(full.y) / 2);
      expect(Math.abs(reduced.scaleY - 1)).toBeLessThan(
        Math.abs(full.scaleY - 1) / 2,
      );
      expect(Math.abs(reduced.rotation)).toBeLessThan(
        Math.abs(full.rotation) / 2,
      );
    });
  });

  describe('combinePoses', () => {
    it('adds offsets and rotation and multiplies scales', () => {
      expect(
        combinePoses(
          { x: 1, y: -2, scaleX: 1.1, scaleY: 0.9, rotation: 0.1, spin: 0 },
          { x: 3, y: -4, scaleX: 2, scaleY: 0.5, rotation: 0.2, spin: 1 },
        ),
      ).toEqual({
        x: 4,
        y: -6,
        scaleX: 2.2,
        scaleY: 0.45,
        rotation: expect.closeTo(0.3),
        spin: 1,
      });
    });
  });

  it('covers every illustrated mascot without Live2D groups', () => {
    for (const id of Object.keys(MASCOT_ILLUSTRATIONS) as MascotModelId[]) {
      expect(groupsFor(id)).toBeNull();
    }
  });
});
