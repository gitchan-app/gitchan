export type MascotEdition = 'personal' | 'company';

export type RigExpression =
  | 'idle'
  | 'blink'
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

export interface IRigManifest {
  id: string;
  name: string;
  license: string;
  builds: MascotEdition[];
  preview: string;
  size: [number, number];
  parts: IRigPart[];
  frames?: Partial<Record<RigExpression, string>>;
  introFrames?: Partial<
    Record<RigExpression, { image: string; durationMs: number }>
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
declare const __GITCHAN_RIGS__: Record<string, IRigManifest>;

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
): RigExpression {
  if (reaction && nowMs < reaction.untilMs) {
    return reaction.expression;
  }
  return !reducedMotion && nowMs % 4200 >= 4060 ? 'blink' : 'idle';
}
