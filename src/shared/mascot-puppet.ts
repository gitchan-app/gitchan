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
  reactions: IVrmManifest['reactions'];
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

/** Body motion of a pose at a given strength. Turns are shares, moves are pixels. */
export function puppetPose(pose: string, strength: number, beat: number) {
  const motion = { nod: 0, tilt: 0, lean: 0, hop: 0 };
  switch (pose) {
    case 'nod':
      motion.nod = 1.4 * strength;
      motion.lean = 4 * strength;
      break;
    case 'wave':
      motion.tilt = 0.05 * strength * beat;
      motion.lean = 14 * strength * beat;
      break;
    case 'lean':
      motion.tilt = -0.07 * strength;
      motion.lean = 16 * strength;
      break;
    case 'raiseHand':
      motion.hop = 26 * strength;
      motion.tilt = 0.035 * strength;
      break;
    default:
      break;
  }
  return motion;
}
