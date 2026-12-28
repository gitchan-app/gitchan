import type { IRigManifest } from './mascot-rigs';
import type { IVrmManifest } from './mascot-vrm';

type Point = [number, number];

/** One eye. Heights are drawing pixels, bends lift the lids toward the corners. */
export interface IPuppetEye {
  center: number;
  half: number;
  low: number;
  up: number;
  lowBend: number;
  lowTilt: number;
  upBend: Point;
  /** Side of the outer corner, minus one for left. */
  outer: -1 | 1;
}

/** A soft part that swings from its root toward its tip. */
export interface IPuppetSway {
  root: Point;
  tip: Point;
  radius: number;
  amount: Point;
}

/** Where the drawing bends. All values are pixels of the drawing. */
export interface IPuppetRig {
  size: Point;
  feet: number;
  face: [number, number, number, number];
  neck: { pivot: Point; still: number; free: number };
  head: { center: Point; radius: Point; left: Point; right: Point };
  fringe: { top: number; bottom: number; left: Point; right: Point };
  eyes: [IPuppetEye, IPuppetEye];
  /** Least is the height the mouth opens from, larger when it rests open. */
  mouth: { open: Point; oh: Point; least: number };
  skirt: { top: number; hem: number; still: number; sway: number };
  sways: [IPuppetSway, IPuppetSway, IPuppetSway, IPuppetSway];
}

export const PUPPET_LAYERS = [
  'body',
  'bangs',
  'white',
  'iris',
  'lash',
  'lip',
  'open',
  'oh',
  'joy',
  'spark',
] as const;

export interface IPuppetManifest extends IRigManifest {
  kind: 'puppet';
  layers: Record<(typeof PUPPET_LAYERS)[number], string>;
  puppet: IPuppetRig;
  frames: IVrmManifest['frames'];
  reactions: Record<
    Exclude<keyof IVrmManifest['reactions'], 'rightClick'>,
    IPuppetReaction
  > & { rightClick?: IPuppetReaction };
  skill?: IPuppetSkill;
  /** Moves played in turn by clicks. */
  taps?: IPuppetReaction[];
  camera: IVrmManifest['camera'];
}

export interface IPuppetFace {
  open: number;
  joy: number;
  mouth: number;
  oh: number;
}

/** Lid and mouth values of an expression at a given strength. */
export function puppetFace(
  expression: string | null,
  strength: number,
): IPuppetFace {
  const face = { open: 1, joy: 0, mouth: 0, oh: 0 };
  switch (expression) {
    case 'happy':
      face.joy = strength > 0.3 ? 1 : 0;
      face.open = 1 - Math.min(strength / 0.3, 1);
      face.mouth = Math.min(strength * 1.6, 1);
      break;
    case 'surprised':
      face.oh = Math.min(strength * 1.8, 1);
      break;
    case 'aa':
      face.mouth = 0.7 * Math.min(strength * 1.6, 1);
      break;
    case 'relaxed':
      face.open = 1 - 0.35 * strength;
      break;
    case 'blink':
      face.open = 1 - strength;
      break;
    default:
      break;
  }
  return face;
}

export const PUPPET_MOVES = [
  'rest',
  'pop',
  'nod',
  'sway',
  'bow',
  'cheer',
  'dance',
  'spin',
  'shake',
  'peek',
  'float',
  'cast',
  'idol',
  'tinker',
  'blink',
  'ritual',
  'combo',
  'groove',
  'serve',
  'strike',
] as const;
export type PuppetMove = (typeof PUPPET_MOVES)[number];

/** How a character reacts to one event. */
export interface IPuppetReaction {
  expression: string | null;
  pose: PuppetMove;
  /** A small burst of particles, or the whole signature skill. */
  effect?: 'spark' | 'skill';
}

export const PUPPET_SKILLS = [
  'prism',
  'stage',
  'clockwork',
  'hack',
  'shrine',
  'arcade',
  'grimoire',
  'onair',
  'banquet',
  'superstar',
] as const;

/** The signature skill. The source is where its light comes from. */
export interface IPuppetSkill {
  name: (typeof PUPPET_SKILLS)[number];
  source: Point;
  colors: [string, string, string];
}

export const PUPPET_SKILL_MS = 3400;
const SKILL_MOVES: PuppetMove[] = [
  'cast',
  'idol',
  'tinker',
  'blink',
  'ritual',
  'combo',
  'groove',
  'serve',
  'strike',
];
const MOVE_MS: Partial<Record<PuppetMove, number>> = {
  pop: 700,
  nod: 1000,
  sway: 2000,
  bow: 1500,
  cheer: 1400,
  dance: 2400,
  spin: 1300,
  shake: 700,
  peek: 1500,
  float: 3000,
};

export function puppetMoveMs(move: PuppetMove, effect?: string): number {
  return effect === 'skill' || SKILL_MOVES.includes(move)
    ? PUPPET_SKILL_MS
    : (MOVE_MS[move] ?? 900);
}

/** Offsets are pixels of the drawing. Wide, tall and flip are factors. */
export interface IPuppetMotion {
  nod: number;
  tilt: number;
  lean: number;
  hop: number;
  dash: number;
  wide: number;
  tall: number;
  flip: number;
}

export const PUPPET_REST: IPuppetMotion = {
  nod: 0,
  tilt: 0,
  lean: 0,
  hop: 0,
  dash: 0,
  wide: 1,
  tall: 1,
  flip: 1,
};

function ease(from: number, to: number, value: number): number {
  const k = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return k * k * (3 - 2 * k);
}

/** One jump between two moments, with a crouch before and after it. */
function leap(k: number, from: number, to: number, height: number) {
  const air = Math.min(Math.max((k - from) / (to - from), 0), 1);
  const room = (to - from) * 0.35;
  const crouch =
    Math.sin(Math.PI * Math.min(Math.max((k - from + room) / room, 0), 1)) +
    1.2 * Math.sin(Math.PI * Math.min(Math.max((k - to) / room, 0), 1));
  const stretch = Math.sin(Math.PI * air);
  return {
    hop: height * 4 * air * (1 - air),
    squash: 0.05 * stretch - 0.065 * crouch,
  };
}

/** Body motion of a move, from zero at its start to one at its end. */
export function puppetMove(move: PuppetMove, k: number): IPuppetMotion {
  const motion = { ...PUPPET_REST };
  if (k <= 0 || k >= 1) {
    return motion;
  }
  const wave = (turns: number) => Math.sin(2 * Math.PI * turns * k);
  const hold = ease(0, 0.14, k) * ease(1, 0.84, k);
  const squash = (value: number) => {
    motion.tall += value;
    motion.wide -= value * 0.7;
  };
  const jump = (from: number, to: number, height: number) => {
    const { hop, squash: value } = leap(k, from, to, height);
    motion.hop += hop;
    squash(value);
  };
  const twirl = (from: number, to: number, turns = 1) => {
    motion.flip = Math.cos(2 * Math.PI * turns * ease(from, to, k));
  };

  switch (move) {
    case 'pop':
      squash(0.1 * wave(1.5) * (1 - k));
      break;
    case 'nod':
      motion.nod = 1.6 * hold * Math.abs(wave(1));
      motion.lean = 6 * hold;
      break;
    case 'sway':
      motion.lean = 26 * wave(1.5) * hold;
      motion.tilt = 0.05 * wave(1.5) * hold;
      break;
    case 'bow':
      motion.nod = 2.4 * hold;
      motion.tilt = 0.03 * hold;
      squash(-0.045 * hold);
      break;
    case 'cheer':
      jump(0.12, 0.45, 105);
      jump(0.58, 0.84, 60);
      motion.tilt = 0.06 * wave(2) * hold;
      break;
    case 'dance':
      motion.lean = 34 * wave(2) * hold;
      motion.tilt = -0.07 * wave(2) * hold;
      motion.hop = 26 * Math.abs(wave(2)) * hold;
      squash(0.03 * Math.cos(16 * Math.PI * k) * hold);
      break;
    case 'spin':
      jump(0.1, 0.8, 80);
      twirl(0.12, 0.78);
      break;
    case 'shake':
      motion.dash = 16 * wave(7) * (1 - k);
      jump(0.02, 0.4, 45);
      break;
    case 'peek':
      motion.lean = 42 * hold;
      motion.tilt = -0.09 * hold;
      motion.wide += 0.05 * hold;
      motion.tall += 0.05 * hold;
      break;
    case 'float':
      motion.hop = (75 + 14 * wave(2)) * hold;
      motion.lean = 18 * wave(1) * hold;
      motion.tilt = 0.04 * wave(1) * hold;
      break;
    case 'cast':
      squash(-0.07 * ease(0, 0.1, k) * ease(0.24, 0.16, k));
      motion.hop = (95 + 10 * wave(3)) * ease(0.16, 0.3, k) * ease(1, 0.82, k);
      motion.lean = -22 * ease(0.05, 0.2, k) + 40 * ease(0.2, 0.28, k);
      motion.lean *= ease(1, 0.8, k);
      motion.tilt = 0.05 * wave(1) * hold;
      break;
    case 'idol':
      motion.lean = 36 * wave(3) * hold;
      motion.tilt = -0.08 * wave(3) * hold;
      motion.hop = 24 * Math.abs(wave(3)) * hold;
      jump(0.22, 0.42, 90);
      twirl(0.22, 0.42);
      break;
    case 'tinker':
      motion.dash = 7 * wave(16) * ease(0.24, 0.18, k) * hold;
      motion.nod = 1.2 * ease(0, 0.08, k) * ease(0.26, 0.2, k);
      jump(0.25, 0.45, 100);
      motion.nod += 2.2 * ease(0.58, 0.68, k) * ease(0.94, 0.84, k);
      break;
    case 'blink': {
      const steps = [0, 0, -115, 110, -60, 0, 0, 0, 0, 0, 0, 0];
      motion.dash = steps[Math.floor(k * 12)];
      motion.lean = 20 * hold;
      jump(0.45, 0.62, 45);
      break;
    }
    case 'ritual':
      motion.hop = (60 + 10 * wave(2)) * hold;
      motion.nod = 1.2 * wave(2) * hold;
      motion.lean = 14 * wave(1) * hold;
      break;
    case 'combo':
      jump(0.06, 0.2, 70);
      jump(0.25, 0.42, 130);
      jump(0.48, 0.62, 80);
      jump(0.68, 0.82, 80);
      twirl(0.48, 0.62);
      motion.tilt = 0.07 * wave(4) * hold;
      break;
    case 'groove':
      motion.dash = 26 * wave(2) * hold;
      motion.tilt = 0.09 * wave(4) * hold;
      motion.hop = 22 * Math.abs(wave(4)) * hold;
      jump(0.24, 0.42, 80);
      break;
    case 'serve':
      motion.lean = -26 * ease(0.02, 0.16, k) * ease(0.36, 0.26, k);
      twirl(0.1, 0.3);
      motion.nod = 2.4 * ease(0.52, 0.64, k) * ease(0.96, 0.84, k);
      motion.tilt = 0.04 * ease(0.52, 0.64, k) * ease(0.96, 0.84, k);
      squash(-0.03 * ease(0.52, 0.64, k) * ease(0.96, 0.84, k));
      break;
    case 'strike':
      squash(-0.08 * ease(0, 0.12, k) * ease(0.24, 0.18, k));
      motion.lean = -40 * ease(0.02, 0.18, k) * ease(0.27, 0.22, k);
      motion.lean += 46 * ease(0.22, 0.28, k) * ease(1, 0.84, k);
      jump(0.24, 0.42, 95);
      motion.hop += 20 * Math.abs(wave(3)) * ease(0.45, 0.55, k) * hold;
      break;
    default:
      break;
  }
  return motion;
}

/** Mixes two motions, so an interrupted move never snaps. */
export function blendMotion(
  from: IPuppetMotion,
  to: IPuppetMotion,
  share: number,
): IPuppetMotion {
  const mixed = { ...to };
  for (const key of Object.keys(mixed) as (keyof IPuppetMotion)[]) {
    mixed[key] = from[key] + (to[key] - from[key]) * share;
  }
  return mixed;
}
