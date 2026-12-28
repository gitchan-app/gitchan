/**
 * Motion planning for the desktop mascot.
 *
 * Every mascot reacts to the same kinds of motion. Live2D models play their
 * own motion groups. Illustrated mascots are still images, so they are moved
 * by transforming the sprite with the procedural effects below. A Live2D model
 * without a reaction group gets a procedural effect as well, so a reaction is
 * always visible.
 *
 * The mascot page reaches these functions through the mascot preload bridge.
 * Everything here is pure, which keeps the motion rules unit testable.
 */

/** Reactions the mascot can be asked to play. Idle is continuous instead. */
export const MASCOT_MOTION_KINDS = [
  'tap',
  'notification',
  'random',
  'rightClick',
] as const;

export type MascotMotionKind = (typeof MASCOT_MOTION_KINDS)[number];

export function isMascotMotionKind(value: unknown): value is MascotMotionKind {
  return MASCOT_MOTION_KINDS.includes(value as MascotMotionKind);
}

/** Group that the Live2D library plays on its own while nothing else runs. */
export const LIVE2D_IDLE_GROUP = 'Idle';

/** Preferred Live2D group for reactions. */
export const LIVE2D_REACTION_GROUP = 'TapBody';

/** Transform applied on top of the resting position of the mascot. */
export interface IMascotPose {
  /** Horizontal offset in pixels at full mascot size. */
  x: number;
  /** Vertical offset in pixels at full mascot size. Negative is up. */
  y: number;
  scaleX: number;
  scaleY: number;
  /** Radians, clockwise, around the feet. */
  rotation: number;
  /**
   * Radians, clockwise, around the middle of the artwork. A turn around the
   * feet swings the head far out to the side, so a full turn uses this one.
   */
  spin: number;
}

export const REST_POSE: Readonly<IMascotPose> = Object.freeze({
  x: 0,
  y: 0,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  spin: 0,
});

interface IKeyframe {
  /** Position in the effect, from 0 to 1. */
  at: number;
  pose: Readonly<Partial<IMascotPose>>;
}

interface IEffectDefinition {
  durationMs: number;
  keyframes: readonly IKeyframe[];
  /**
   * A full turn only reads as a spin at full strength, so its spin is not
   * scaled down with the amplitude.
   */
  fixedSpin?: boolean;
}

const TURN = Math.PI * 2;

/**
 * Procedural reactions, authored for a mascot at full size. Every effect
 * starts and ends at rest so it can begin at any moment.
 */
export const MASCOT_EFFECTS = {
  /** Tap. Squash down, stretch up into a small hop, land and settle. */
  squash: {
    durationMs: 640,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.14, pose: { scaleX: 1.16, scaleY: 0.82 } },
      { at: 0.36, pose: { scaleX: 0.9, scaleY: 1.14, y: -16 } },
      { at: 0.54, pose: { scaleX: 0.97, scaleY: 1.04, y: -20 } },
      { at: 0.72, pose: { scaleX: 1.12, scaleY: 0.88 } },
      { at: 0.86, pose: { scaleX: 0.97, scaleY: 1.03 } },
      { at: 1, pose: {} },
    ],
  },
  duck: {
    durationMs: 560,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.16, pose: { scaleX: 1.24, scaleY: 0.68, y: 2 } },
      { at: 0.38, pose: { scaleX: 1.18, scaleY: 0.74, y: 2 } },
      { at: 0.72, pose: { scaleX: 0.99, scaleY: 1.04 } },
      { at: 1, pose: {} },
    ],
  },
  /** Notification. Crouch, jump, shake side to side in the air and land. */
  jumpShake: {
    durationMs: 1150,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.1, pose: { scaleX: 1.12, scaleY: 0.86 } },
      { at: 0.26, pose: { scaleX: 0.9, scaleY: 1.14, y: -30 } },
      { at: 0.36, pose: { y: -36, rotation: 0.16, x: 4 } },
      { at: 0.46, pose: { y: -36, rotation: -0.16, x: -4 } },
      { at: 0.56, pose: { y: -30, rotation: 0.12, x: 3 } },
      { at: 0.68, pose: { scaleX: 1.12, scaleY: 0.88, rotation: -0.06 } },
      { at: 0.8, pose: { rotation: 0.04 } },
      { at: 0.9, pose: { scaleX: 0.98, scaleY: 1.02 } },
      { at: 1, pose: {} },
    ],
  },
  /** Random. Rock from side to side. */
  wiggle: {
    durationMs: 960,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.14, pose: { rotation: 0.16, x: 5 } },
      { at: 0.32, pose: { rotation: -0.16, x: -5 } },
      { at: 0.5, pose: { rotation: 0.11, x: 3 } },
      { at: 0.68, pose: { rotation: -0.07, x: -2 } },
      { at: 0.84, pose: { rotation: 0.03 } },
      { at: 1, pose: {} },
    ],
  },
  /** Random. Hop and spin a full turn around the middle of the artwork. */
  spinHop: {
    durationMs: 1000,
    fixedSpin: true,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.12, pose: { scaleX: 1.12, scaleY: 0.86 } },
      { at: 0.3, pose: { scaleX: 0.94, scaleY: 1.08, y: -34 } },
      { at: 0.62, pose: { y: -34, spin: TURN } },
      { at: 0.78, pose: { scaleX: 1.1, scaleY: 0.9, spin: TURN } },
      { at: 0.9, pose: { scaleX: 0.98, scaleY: 1.02, spin: TURN } },
      { at: 1, pose: { spin: TURN } },
    ],
  },
  /** Random. Two nods. */
  nod: {
    durationMs: 900,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.18, pose: { scaleY: 0.88, scaleX: 1.05, rotation: 0.08, y: 2 } },
      { at: 0.36, pose: { scaleY: 1.03 } },
      { at: 0.56, pose: { scaleY: 0.88, scaleX: 1.05, rotation: 0.08, y: 2 } },
      { at: 0.76, pose: { scaleY: 1.02 } },
      { at: 1, pose: {} },
    ],
  },
  /** Right click. A startled jump with a quick shiver. */
  startle: {
    durationMs: 720,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.12, pose: { scaleX: 0.88, scaleY: 1.16, y: -22 } },
      { at: 0.26, pose: { y: -24, x: 4, rotation: 0.05 } },
      { at: 0.36, pose: { y: -22, x: -4, rotation: -0.05 } },
      { at: 0.46, pose: { y: -18, x: 3, rotation: 0.03 } },
      { at: 0.62, pose: { scaleX: 1.12, scaleY: 0.88 } },
      { at: 0.8, pose: { scaleX: 0.98, scaleY: 1.02 } },
      { at: 1, pose: {} },
    ],
  },
  /** Move. A quick turn on the spot, like a paper figure. */
  twirl: {
    durationMs: 950,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.12, pose: { scaleX: 1.1, scaleY: 0.88 } },
      { at: 0.36, pose: { scaleX: -1, scaleY: 1.06, y: -20 } },
      { at: 0.6, pose: { scaleX: 1, scaleY: 1.06, y: -20 } },
      { at: 0.76, pose: { scaleX: 1.1, scaleY: 0.9 } },
      { at: 0.9, pose: { scaleX: 0.98, scaleY: 1.02 } },
      { at: 1, pose: {} },
    ],
  },
  /** Move. Three hops, each lower than the last. */
  bounce: {
    durationMs: 1350,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.07, pose: { scaleX: 1.14, scaleY: 0.84 } },
      { at: 0.2, pose: { scaleX: 0.93, scaleY: 1.08, y: -40 } },
      { at: 0.34, pose: { scaleX: 1.14, scaleY: 0.84 } },
      { at: 0.47, pose: { scaleX: 0.95, scaleY: 1.06, y: -27 } },
      { at: 0.6, pose: { scaleX: 1.1, scaleY: 0.88 } },
      { at: 0.72, pose: { scaleX: 0.97, scaleY: 1.03, y: -14 } },
      { at: 0.84, pose: { scaleX: 1.06, scaleY: 0.94 } },
      { at: 1, pose: {} },
    ],
  },
  /** Move. Skips to one side and back again. */
  skip: {
    durationMs: 1300,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.12, pose: { x: 6, y: -20, rotation: 0.12 } },
      { at: 0.24, pose: { x: 12, scaleX: 1.08, scaleY: 0.92 } },
      { at: 0.38, pose: { x: 0, y: -24, rotation: -0.1 } },
      { at: 0.5, pose: { x: -12, scaleX: 1.08, scaleY: 0.92 } },
      { at: 0.66, pose: { x: -5, y: -26, rotation: 0.1 } },
      { at: 0.82, pose: { scaleX: 1.1, scaleY: 0.9 } },
      { at: 1, pose: {} },
    ],
  },
  /** Move. Rises slowly, drifts and comes down softly. */
  float: {
    durationMs: 1700,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.3, pose: { y: -30, rotation: 0.05, scaleY: 1.03 } },
      { at: 0.5, pose: { y: -36, x: 5, rotation: -0.05 } },
      { at: 0.72, pose: { y: -28, x: -4, rotation: 0.04 } },
      { at: 0.92, pose: { scaleX: 1.03, scaleY: 0.97 } },
      { at: 1, pose: {} },
    ],
  },
  /** Move. Swells with pride and pops back. */
  puff: {
    durationMs: 1100,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.2, pose: { scaleX: 0.93, scaleY: 0.93 } },
      { at: 0.42, pose: { scaleX: 1.16, scaleY: 1.16 } },
      { at: 0.52, pose: { scaleX: 1.12, scaleY: 1.18 } },
      { at: 0.62, pose: { scaleX: 1.17, scaleY: 1.14 } },
      { at: 0.8, pose: { scaleX: 0.96, scaleY: 1.04, y: -6 } },
      { at: 1, pose: {} },
    ],
  },
  /** Move. A polite bow with a small hop at the end. */
  bow: {
    durationMs: 1300,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.22, pose: { scaleY: 0.86, scaleX: 1.04, rotation: 0.16 } },
      { at: 0.46, pose: { scaleY: 0.86, scaleX: 1.04, rotation: 0.16 } },
      { at: 0.66, pose: { scaleX: 0.95, scaleY: 1.07, y: -16 } },
      { at: 0.84, pose: { scaleX: 1.07, scaleY: 0.93 } },
      { at: 1, pose: {} },
    ],
  },
  /** Move. A quick dance step from side to side. */
  shimmy: {
    durationMs: 1400,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.1, pose: { x: 7, scaleY: 0.92, rotation: 0.07 } },
      { at: 0.2, pose: { y: -7, scaleY: 1.04 } },
      { at: 0.3, pose: { x: -7, scaleY: 0.92, rotation: -0.07 } },
      { at: 0.4, pose: { y: -7, scaleY: 1.04 } },
      { at: 0.5, pose: { x: 8, scaleY: 0.9, rotation: 0.09 } },
      { at: 0.6, pose: { y: -9, scaleY: 1.05 } },
      { at: 0.7, pose: { x: -8, scaleY: 0.9, rotation: -0.09 } },
      { at: 0.85, pose: { y: -14, scaleX: 0.95, scaleY: 1.07 } },
      { at: 1, pose: {} },
    ],
  },
  /** Move. Leans back, darts across and slides home. */
  dash: {
    durationMs: 1050,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.2, pose: { x: -9, rotation: -0.14, scaleX: 0.94 } },
      { at: 0.36, pose: { x: 15, rotation: 0.2, scaleX: 1.12, scaleY: 0.94 } },
      { at: 0.52, pose: { x: 12, rotation: 0.06 } },
      { at: 0.72, pose: { x: -4, y: -12, rotation: -0.08 } },
      { at: 0.88, pose: { scaleX: 1.06, scaleY: 0.94 } },
      { at: 1, pose: {} },
    ],
  },
  /** Move. Tilts far to each side to have a look. */
  peek: {
    durationMs: 1500,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.18, pose: { rotation: 0.2, x: 5, scaleY: 0.97 } },
      { at: 0.38, pose: { rotation: 0.2, x: 5, scaleY: 0.97 } },
      { at: 0.56, pose: { rotation: -0.2, x: -5, scaleY: 0.97 } },
      { at: 0.76, pose: { rotation: -0.2, x: -5, scaleY: 0.97 } },
      { at: 0.88, pose: { scaleY: 1.05, y: -8 } },
      { at: 1, pose: {} },
    ],
  },
  /** Skill. Gathers light, hovers and lands. */
  soar: {
    durationMs: 3400,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.1, pose: { scaleX: 1.12, scaleY: 0.86 } },
      { at: 0.25, pose: { scaleX: 0.95, scaleY: 1.08, y: -36 } },
      { at: 0.32, pose: { y: -38, scaleX: 1.08, scaleY: 1.08 } },
      { at: 0.48, pose: { y: -34, x: 4, rotation: 0.05 } },
      { at: 0.64, pose: { y: -40, x: -4, rotation: -0.05 } },
      { at: 0.8, pose: { y: -32, rotation: 0.02 } },
      { at: 0.89, pose: { scaleX: 1.1, scaleY: 0.9 } },
      { at: 0.95, pose: { scaleX: 0.98, scaleY: 1.02 } },
      { at: 1, pose: {} },
    ],
  },
  /** Skill. Two turns in the air around the burst of light. */
  whirl: {
    durationMs: 3400,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.08, pose: { scaleX: 1.12, scaleY: 0.86 } },
      { at: 0.16, pose: { scaleX: -1, y: -26 } },
      { at: 0.24, pose: { scaleX: 1.06, scaleY: 1.1, y: -34 } },
      { at: 0.32, pose: { scaleX: 1.08, scaleY: 1.08, y: -34 } },
      { at: 0.46, pose: { y: -26, rotation: 0.07 } },
      { at: 0.58, pose: { y: -32, rotation: -0.07 } },
      { at: 0.68, pose: { scaleX: -1, y: -34 } },
      { at: 0.78, pose: { scaleX: 1, y: -30 } },
      { at: 0.87, pose: { scaleX: 1.12, scaleY: 0.88 } },
      { at: 0.94, pose: { scaleX: 0.98, scaleY: 1.03 } },
      { at: 1, pose: {} },
    ],
  },
  /** Skill. Crouches, trembles and leaps with the burst. */
  charge: {
    durationMs: 3400,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.07, pose: { scaleX: 1.14, scaleY: 0.82 } },
      { at: 0.1, pose: { scaleX: 1.15, scaleY: 0.81, x: 2 } },
      { at: 0.13, pose: { scaleX: 1.15, scaleY: 0.81, x: -2 } },
      { at: 0.16, pose: { scaleX: 1.16, scaleY: 0.8, x: 2 } },
      { at: 0.19, pose: { scaleX: 1.16, scaleY: 0.8, x: -2 } },
      { at: 0.28, pose: { scaleX: 0.9, scaleY: 1.16, y: -48 } },
      { at: 0.37, pose: { scaleX: 1.14, scaleY: 0.86 } },
      { at: 0.47, pose: { y: -28, rotation: 0.12 } },
      { at: 0.56, pose: { scaleX: 1.1, scaleY: 0.9 } },
      { at: 0.66, pose: { y: -28, rotation: -0.12 } },
      { at: 0.75, pose: { scaleX: 1.1, scaleY: 0.9 } },
      { at: 0.84, pose: { scaleX: 1.08, scaleY: 1.08, y: -8 } },
      { at: 0.93, pose: { scaleX: 1.03, scaleY: 0.97 } },
      { at: 1, pose: {} },
    ],
  },
  /** Skill. A dance that jumps on the burst. */
  groove: {
    durationMs: 3400,
    keyframes: [
      { at: 0, pose: {} },
      { at: 0.07, pose: { x: 7, scaleY: 0.92, rotation: 0.08 } },
      { at: 0.14, pose: { x: -7, scaleY: 0.92, rotation: -0.08 } },
      { at: 0.2, pose: { scaleX: 1.12, scaleY: 0.84 } },
      { at: 0.29, pose: { scaleX: 0.92, scaleY: 1.12, y: -42 } },
      { at: 0.38, pose: { scaleX: 1.12, scaleY: 0.88 } },
      { at: 0.46, pose: { x: 8, y: -10, rotation: 0.1 } },
      { at: 0.52, pose: { x: 9, scaleY: 0.91, rotation: 0.08 } },
      { at: 0.6, pose: { x: -8, y: -10, rotation: -0.1 } },
      { at: 0.66, pose: { x: -9, scaleY: 0.91, rotation: -0.08 } },
      { at: 0.75, pose: { scaleX: -1, y: -22 } },
      { at: 0.84, pose: { scaleX: 1, y: -14 } },
      { at: 0.92, pose: { scaleX: 1.08, scaleY: 0.92 } },
      { at: 1, pose: {} },
    ],
  },
} as const satisfies Record<string, IEffectDefinition>;

export type MascotEffectId = keyof typeof MASCOT_EFFECTS;

/** Random reaction variants for illustrated mascots. */
const ILLUSTRATION_RANDOM_EFFECTS: readonly MascotEffectId[] = [
  'wiggle',
  'spinHop',
  'nod',
];

/** Spinning a tall Live2D model clips it against the window, so it never spins. */
const LIVE2D_RANDOM_EFFECTS: readonly MascotEffectId[] = ['wiggle', 'nod'];

/**
 * Live2D models are tall and pivot near the window bottom, so an effect that
 * plays next to a motion group runs at a smaller strength.
 */
export const LIVE2D_OVERLAY_AMPLITUDE = 0.45;

/** A model without a reaction group relies on the effect alone. */
export const LIVE2D_FALLBACK_AMPLITUDE = 0.8;

/** Strength of reactions while the system asks for reduced motion. */
export const REDUCED_MOTION_AMPLITUDE = 0.6;

/** Strength of the idle loop while the system asks for reduced motion. */
export const REDUCED_IDLE_AMPLITUDE = 0.3;

export interface IMascotMotionContext {
  /**
   * Motion groups of a Live2D model, mapped to how many motions each group
   * has. Null for an illustrated mascot.
   */
  live2dGroups: Record<string, number> | null;
  reducedMotion?: boolean;
  /** Source of randomness, injectable for tests. Returns a number below 1. */
  random?: () => number;
}

export interface IMascotMotionPlan {
  /**
   * Live2D group to start with forced priority. The index is omitted when the
   * model may pick any motion of the group.
   */
  live2dMotion: { group: string; index?: number } | null;
  /** Procedural effect to play on top, if any. */
  effect: MascotEffectId | null;
  /** Strength of the effect, where 1 is the authored strength. */
  amplitude: number;
}

function pick<T>(items: readonly T[], random: () => number): T {
  const index = Math.min(Math.floor(random() * items.length), items.length - 1);
  return items[Math.max(index, 0)];
}

/** The group a Live2D model uses for reactions, or null when it has none. */
export function findReactionGroup(
  groups: Record<string, number>,
): string | null {
  const names = Object.keys(groups).filter((name) => groups[name] > 0);

  if (names.includes(LIVE2D_REACTION_GROUP)) {
    return LIVE2D_REACTION_GROUP;
  }

  return (
    names.find((name) => name !== LIVE2D_IDLE_GROUP && /tap/i.test(name)) ??
    null
  );
}

function planIllustrationMotion(
  kind: MascotMotionKind,
  reducedMotion: boolean,
  random: () => number,
): IMascotMotionPlan {
  const amplitude = reducedMotion ? REDUCED_MOTION_AMPLITUDE : 1;

  switch (kind) {
    case 'tap':
      return { live2dMotion: null, effect: 'squash', amplitude };
    case 'notification':
      return { live2dMotion: null, effect: 'jumpShake', amplitude };
    case 'rightClick':
      return { live2dMotion: null, effect: 'startle', amplitude };
    default: {
      // Random. A full spin is the one effect that cannot be toned down, so
      // it is left out when the system asks for reduced motion.
      const variants = reducedMotion
        ? ILLUSTRATION_RANDOM_EFFECTS.filter((effect) => effect !== 'spinHop')
        : ILLUSTRATION_RANDOM_EFFECTS;

      return { live2dMotion: null, effect: pick(variants, random), amplitude };
    }
  }
}

function planLive2dMotion(
  kind: MascotMotionKind,
  groups: Record<string, number>,
  reducedMotion: boolean,
  random: () => number,
): IMascotMotionPlan {
  const reactionGroup = findReactionGroup(groups);
  const hasIdle = (groups[LIVE2D_IDLE_GROUP] ?? 0) > 0;
  const strength = reducedMotion ? REDUCED_MOTION_AMPLITUDE : 1;

  // Without a reaction group the forced idle motion is barely different from
  // what is already playing, so the procedural effect carries the reaction.
  const fallbackMotion = hasIdle ? { group: LIVE2D_IDLE_GROUP } : null;
  const overlay = (effect: MascotEffectId): IMascotMotionPlan =>
    reactionGroup
      ? {
          live2dMotion: { group: reactionGroup },
          effect,
          amplitude: LIVE2D_OVERLAY_AMPLITUDE * strength,
        }
      : {
          live2dMotion: fallbackMotion,
          effect,
          amplitude: LIVE2D_FALLBACK_AMPLITUDE * strength,
        };

  switch (kind) {
    case 'tap':
      // The tap motion of the model is the reaction. Only a model without one
      // needs the squash.
      return reactionGroup
        ? {
            live2dMotion: { group: reactionGroup },
            effect: null,
            amplitude: 0,
          }
        : overlay('squash');
    case 'notification':
      return overlay('jumpShake');
    case 'rightClick':
      return overlay('startle');
    default: {
      // Random. Any motion of the model with a light procedural overlay.
      const names = Object.keys(groups).filter((name) => groups[name] > 0);
      const nonIdle = names.filter((name) => name !== LIVE2D_IDLE_GROUP);
      const candidates = nonIdle.length > 0 ? nonIdle : names;
      const plan = overlay(pick(LIVE2D_RANDOM_EFFECTS, random));

      if (candidates.length === 0) {
        return plan;
      }

      const group = pick(candidates, random);
      const index = Math.floor(random() * groups[group]);

      return {
        ...plan,
        live2dMotion: {
          group,
          index: Math.min(Math.max(index, 0), groups[group] - 1),
        },
      };
    }
  }
}

/** Decide what a mascot plays for a reaction. */
export function planMascotMotion(
  kind: MascotMotionKind,
  context: IMascotMotionContext,
): IMascotMotionPlan {
  const reducedMotion = context.reducedMotion === true;
  const random = context.random ?? Math.random;

  return context.live2dGroups
    ? planLive2dMotion(kind, context.live2dGroups, reducedMotion, random)
    : planIllustrationMotion(kind, reducedMotion, random);
}

/** Ease in and out between two keyframes. */
function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function channel(
  keyframes: readonly IKeyframe[],
  name: keyof IMascotPose,
  progress: number,
): number {
  const rest = REST_POSE[name];
  let previous = { at: 0, value: rest };

  for (const keyframe of keyframes) {
    const value = keyframe.pose[name] ?? rest;

    if (progress <= keyframe.at) {
      const span = keyframe.at - previous.at;
      const t = span > 0 ? (progress - previous.at) / span : 1;
      return previous.value + (value - previous.value) * smoothstep(t);
    }

    previous = { at: keyframe.at, value };
  }

  return previous.value;
}

/**
 * Pose of an effect the given time after it started. Done turns true once the
 * effect has finished, and the pose is then back at rest.
 */
export function sampleMascotEffect(
  effectId: MascotEffectId,
  elapsedMs: number,
  amplitude = 1,
): { pose: IMascotPose; done: boolean } {
  const effect: IEffectDefinition = MASCOT_EFFECTS[effectId];

  if (!effect || elapsedMs >= effect.durationMs) {
    return { pose: { ...REST_POSE }, done: true };
  }

  const progress = Math.max(elapsedMs, 0) / effect.durationMs;
  const { keyframes } = effect;
  const spin = channel(keyframes, 'spin', progress);

  return {
    pose: {
      x: channel(keyframes, 'x', progress) * amplitude,
      y: channel(keyframes, 'y', progress) * amplitude,
      scaleX: 1 + (channel(keyframes, 'scaleX', progress) - 1) * amplitude,
      scaleY: 1 + (channel(keyframes, 'scaleY', progress) - 1) * amplitude,
      rotation: channel(keyframes, 'rotation', progress) * amplitude,
      spin: effect.fixedSpin ? spin : spin * amplitude,
    },
    done: false,
  };
}

export function getMascotEffectDuration(effectId: MascotEffectId): number {
  return MASCOT_EFFECTS[effectId]?.durationMs ?? 0;
}

/** Breathing cycle of the idle loop. */
export const IDLE_BREATH_PERIOD_MS = 3200;

/** Side to side sway of the idle loop, slower than the breath. */
export const IDLE_SWAY_PERIOD_MS = 4800;

/**
 * Continuous idle loop for illustrated mascots. The body breathes by
 * stretching up and narrowing slightly, floats a few pixels and sways.
 */
export function sampleIdlePose(
  timeMs: number,
  reducedMotion = false,
): IMascotPose {
  const amplitude = reducedMotion ? REDUCED_IDLE_AMPLITUDE : 1;
  const breath = Math.sin((timeMs / IDLE_BREATH_PERIOD_MS) * TURN);
  const sway = Math.sin((timeMs / IDLE_SWAY_PERIOD_MS) * TURN);

  return {
    x: 0,
    y: -amplitude * 2 * (1 + breath),
    scaleX: 1 - amplitude * 0.018 * breath,
    scaleY: 1 + amplitude * 0.035 * breath,
    rotation: amplitude * 0.03 * sway,
    spin: 0,
  };
}

/** Apply the overlay pose on top of the base pose. Offsets add and scales multiply. */
export function combinePoses(
  base: IMascotPose,
  overlay: IMascotPose,
): IMascotPose {
  return {
    x: base.x + overlay.x,
    y: base.y + overlay.y,
    scaleX: base.scaleX * overlay.scaleX,
    scaleY: base.scaleY * overlay.scaleY,
    rotation: base.rotation + overlay.rotation,
    spin: base.spin + overlay.spin,
  };
}
