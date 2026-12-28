export type MascotEdition = 'personal' | 'company';

export type RigExpression =
  | 'idle'
  | 'blink'
  | 'idleStretch'
  | 'tap'
  | 'pullRequest'
  | 'review'
  | 'mention'
  | 'notification'
  | 'random'
  | 'startle';

export interface IRigPart {
  image: string;
  origin: [number, number];
  pivot: [number, number];
  order: number;
  sway?: number;
  overFrame?: boolean;
  poseLayer?: boolean;
  animations?: Partial<
    Record<RigExpression, 'bob' | 'orbit' | 'pulse' | 'scan' | 'twitch'>
  >;
  expressions?: Partial<Record<RigExpression, string>>;
}

interface IRigIntroFrame {
  image: string;
  durationMs: number;
}

export interface IRigManifest {
  id: string;
  name: string;
  license: string;
  builds: MascotEdition[];
  preview: string;
  size: [number, number];
  parts: IRigPart[];
  frames?: Partial<Record<RigExpression, string>>;
  idleStretch?: boolean;
  introFrames?: Partial<
    Record<RigExpression, IRigIntroFrame | IRigIntroFrame[]>
  >;
  poseRegions?: Partial<
    Record<
      RigExpression,
      { subject: string; bounds: [number, number, number, number][] }
    >
  >;
  motions?: Partial<
    Record<
      RigExpression,
      'squash' | 'duck' | 'jumpShake' | 'wiggle' | 'spinHop' | 'nod' | 'startle'
    >
  >;
}

declare const __GITCHAN_EDITION__: MascotEdition;
type MascotManifest =
  | IRigManifest
  | import('./mascot-vrm').IVrmManifest
  | import('./mascot-puppet').IPuppetManifest;

export function isVrmManifest(
  manifest: MascotManifest,
): manifest is import('./mascot-vrm').IVrmManifest {
  return manifest && 'kind' in manifest && manifest.kind === 'vrm';
}

declare const __GITCHAN_RIGS__: Record<string, MascotManifest>;

export const MASCOT_EDITION = __GITCHAN_EDITION__;
export const MASCOT_RIGS = __GITCHAN_RIGS__;

const NOTIFICATION_EXPRESSIONS: Record<string, RigExpression> = {
  review_requested: 'review',
  mention: 'mention',
  team_mention: 'mention',
};

export function reactionExpression(
  kind: string,
  reason?: string,
  subject?: string,
): RigExpression {
  switch (kind) {
    case 'tap':
      return 'tap';
    case 'rightClick':
      return 'startle';
    case 'random':
      return 'random';
    case 'notification':
      if (reason && Object.hasOwn(NOTIFICATION_EXPRESSIONS, reason)) {
        return NOTIFICATION_EXPRESSIONS[reason];
      }
      return subject === 'PullRequest' ? 'pullRequest' : 'notification';
    default:
      return 'idle';
  }
}

export function sampleRigExpression(
  nowMs: number,
  reducedMotion: boolean,
  reaction?: { expression: RigExpression; untilMs: number },
  idleStretch = false,
): RigExpression {
  if (reaction && nowMs < reaction.untilMs) {
    return reaction.expression;
  }
  if (reducedMotion) {
    return 'idle';
  }
  if (nowMs % 4200 >= 4060) {
    return 'blink';
  }
  const stretchPhase = nowMs % 21000;
  return idleStretch && stretchPhase >= 18000 && stretchPhase < 19200
    ? 'idleStretch'
    : 'idle';
}
