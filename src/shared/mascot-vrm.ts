import type { IRigManifest, RigExpression } from './mascot-rigs';

type BakedEvent = Exclude<RigExpression, 'idleStretch'>;
export type VrmEvent = BakedEvent | 'rightClick';
export type VrmPose = 'rest' | 'nod' | 'wave' | 'lean' | 'raiseHand';
export type VrmExpression =
  | 'happy'
  | 'angry'
  | 'sad'
  | 'relaxed'
  | 'surprised'
  | 'blink'
  | 'aa';

interface IVrmReaction {
  expression: VrmExpression | null;
  pose: VrmPose;
  name?: string;
}

type VrmBox = [number, number, number, number, number, number];

export interface IVrmBounds {
  rest: VrmBox;
  motion: VrmBox;
}

export interface IVrmManifest extends IRigManifest {
  kind: 'vrm';
  builds: ['personal'];
  license: 'L3' | 'L4';
  credit: string;
  model: string;
  sha256: string;
  frames: Record<BakedEvent, string> & { rightClick?: string };
  reactions: Record<BakedEvent, IVrmReaction> & { rightClick?: IVrmReaction };
  camera: { padding: number; bounds?: IVrmBounds };
  lighting: { ambient: number; key: number };
}

export const VRM_REACTIONS: IVrmManifest['reactions'] = {
  idle: { expression: null, pose: 'rest' },
  blink: { expression: 'blink', pose: 'rest' },
  tap: { expression: 'happy', pose: 'nod' },
  pullRequest: { expression: 'happy', pose: 'wave' },
  review: { expression: 'relaxed', pose: 'nod' },
  mention: { expression: 'surprised', pose: 'lean' },
  notification: { expression: 'aa', pose: 'raiseHand' },
  random: { expression: 'happy', pose: 'lean' },
  startle: { expression: 'aa', pose: 'raiseHand' },
  rightClick: { expression: 'angry', pose: 'raiseHand' },
};

const VRM0_NAMES: Partial<Record<VrmExpression, string>> = {
  happy: 'joy',
  sad: 'sorrow',
  relaxed: 'fun',
  aa: 'a',
};

const FALLBACKS: Record<VrmExpression, VrmExpression[]> = {
  happy: ['relaxed'],
  angry: ['surprised', 'sad'],
  sad: ['relaxed'],
  relaxed: ['happy'],
  surprised: ['aa', 'happy'],
  blink: [],
  aa: ['surprised', 'happy'],
};

export function resolveVrmExpression(
  { expression, name }: IVrmReaction,
  names: string[],
): string | null {
  const customName = (value: string) =>
    names.find((candidate) => candidate.toLowerCase() === value.toLowerCase());
  const override = name && (names.includes(name) ? name : customName(name));
  if (override) {
    return override;
  }
  if (!expression) {
    return null;
  }
  for (const preset of [expression, ...FALLBACKS[expression]]) {
    const legacy = VRM0_NAMES[preset];
    const match =
      [preset, legacy].find((candidate) =>
        candidate ? names.includes(candidate) : false,
      ) ?? customName(preset);
    if (match) {
      return match;
    }
  }
  return null;
}

export const VRM_FRAME_WIDTH = 200;
export const VRM_FRAME_HEIGHT = 450;

export function vrmPixelsPerUnit(
  restWidth: number,
  restHeight: number,
  padding: number,
) {
  return (
    Math.min(VRM_FRAME_WIDTH / restWidth, 270 / restHeight) * (1 - padding)
  );
}

export function layoutVrmFrame(
  width: number,
  height: number,
  scale: number,
  camera: IVrmManifest['camera'],
) {
  const bounds = camera.bounds;
  if (!bounds) {
    return null;
  }

  const { rest, motion } = bounds;
  const density = vrmPixelsPerUnit(
    rest[3] - rest[0],
    rest[4] - rest[1],
    camera.padding,
  );
  const artworkWidth = (motion[3] - motion[0]) * density;
  const artworkHeight = (motion[4] - motion[1]) * density;
  const reference = layoutVrmArtwork(
    VRM_FRAME_WIDTH,
    VRM_FRAME_HEIGHT,
    100,
    artworkWidth,
    artworkHeight,
  );
  const target = layoutVrmArtwork(
    width,
    height,
    scale,
    artworkWidth,
    artworkHeight,
  );
  const factor = target.factor / reference.factor;
  return {
    x: (width - VRM_FRAME_WIDTH * factor) / 2,
    y: target.bottom - reference.bottom * factor,
    width: VRM_FRAME_WIDTH * factor,
    height: VRM_FRAME_HEIGHT * factor,
  };
}

export function layoutVrmArtwork(
  width: number,
  height: number,
  scale: number,
  artworkWidth: number,
  artworkHeight: number,
) {
  const margin = 4;
  const factor = Math.min(
    scale / 100,
    (width - 2 * margin) / artworkWidth,
    (height - 2 * margin) / artworkHeight,
  );
  return {
    factor,
    bottom: Math.min(
      height - margin,
      Math.max(height * 0.93, margin + artworkHeight * factor),
    ),
  };
}

export const VRM_IDLE_FPS = 15;
export const VRM_REACTION_FPS = 30;

export function createVrmClock(render: (time: number, delta: number) => void) {
  let frame: number | null = null;
  let previous = Number.NEGATIVE_INFINITY;
  let active = false;
  let fps = VRM_IDLE_FPS;

  function tick(now: number) {
    if (!active) {
      return;
    }
    const elapsed = now - previous;
    if (elapsed >= 1000 / fps - 1) {
      previous = now;
      render(now, Math.min(elapsed / 1000, 0.05));
    }
    if (active) {
      frame = requestAnimationFrame(tick);
    }
  }

  return {
    setRate(rate: number) {
      fps = rate;
    },
    setActive(next: boolean) {
      if (active === next) {
        return;
      }
      active = next;
      if (next) {
        previous = Number.NEGATIVE_INFINITY;
        frame = requestAnimationFrame(tick);
      } else if (frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
      }
    },
  };
}
