import {
  isVrmManifest,
  MASCOT_EDITION,
  MASCOT_RIGS,
  type MascotEdition,
} from './mascot-rigs';

export const APPLICATION = {
  ID: 'com.electron.gitchan',

  NAME: 'GitChan',

  EVENT_PREFIX: 'gitchan:',

  FIRST_RUN_FOLDER: 'gitchan-first-run',

  WEBSITE: 'https://gitchan-app.github.io/gitchan/',

  REPO_SLUG: 'gitchan-app/gitchan',

  DEFAULT_KEYBOARD_SHORTCUT: 'CommandOrControl+Shift+G',

  NOTIFICATION_SOUND: 'gitchan-notify.mp3',

  UPDATE_CHECK_INTERVAL_MS: 24 * 60 * 60 * 1000, // 24 hours

  UPDATE_NOT_AVAILABLE_DISPLAY_MS: 60 * 1000, // 60 seconds
};

// Notification type to sound file mapping
export const NOTIFICATION_SOUNDS = {
  review_requested: 'review-requested.wav',
  mention: 'mention.wav',
  team_mention: 'mention.wav',
  approval_requested: 'approved.wav',
  default: 'default.wav',
} as const;

export type NotificationSoundType = keyof typeof NOTIFICATION_SOUNDS;

/**
 * How a mascot is drawn. Live2D models are rigged characters with their own
 * motion groups. Illustrations are single images that the mascot window
 * animates procedurally.
 */
export type MascotKind = 'live2d' | 'illustration' | 'vrm';

export const MASCOT_LIVE2D_MODELS = {
  hiyori: {
    id: 'hiyori',
    name: 'Hiyori',
    kind: 'live2d',
    license: 'live2d-sample',
  },
  haru: { id: 'haru', name: 'Haru', kind: 'live2d', license: 'live2d-sample' },
  mao: { id: 'mao', name: 'Mao', kind: 'live2d', license: 'live2d-sample' },
  mark: { id: 'mark', name: 'Mark', kind: 'live2d', license: 'live2d-sample' },
  rice: { id: 'rice', name: 'Rice', kind: 'live2d', license: 'live2d-sample' },
  wanko: {
    id: 'wanko',
    name: 'Wanko',
    kind: 'live2d',
    license: 'live2d-sample',
  },
} as const;

export const MASCOT_ILLUSTRATIONS = {
  sprout: {
    id: 'sprout',
    name: 'Sprout',
    kind: 'illustration',
    license: 'unverified',
  },
  ember: {
    id: 'ember',
    name: 'Ember',
    kind: 'illustration',
    license: 'unverified',
  },
  mochi: {
    id: 'mochi',
    name: 'Mochi',
    kind: 'illustration',
    license: 'unverified',
  },
  bolt: {
    id: 'bolt',
    name: 'Bolt',
    kind: 'illustration',
    license: 'unverified',
  },
  orbit: {
    id: 'orbit',
    name: 'Orbit',
    kind: 'illustration',
    license: 'unverified',
  },
  cloud: {
    id: 'cloud',
    name: 'Cloud',
    kind: 'illustration',
    license: 'unverified',
  },
  puddle: {
    id: 'puddle',
    name: 'Puddle',
    kind: 'illustration',
    license: 'unverified',
  },
  nibble: {
    id: 'nibble',
    name: 'Nibble',
    kind: 'illustration',
    license: 'unverified',
  },
  wink: {
    id: 'wink',
    name: 'Wink',
    kind: 'illustration',
    license: 'unverified',
  },
  hoot: { id: 'hoot', name: 'Hoot', kind: 'illustration', license: 'L1' },
  patch: { id: 'patch', name: 'Patch', kind: 'illustration', license: 'L1' },
  maple: { id: 'maple', name: 'Maple', kind: 'illustration', license: 'L1' },
  shelly: { id: 'shelly', name: 'Shelly', kind: 'illustration', license: 'L1' },
  comet: { id: 'comet', name: 'Comet', kind: 'illustration', license: 'L1' },
  bramble: {
    id: 'bramble',
    name: 'Bramble',
    kind: 'illustration',
    license: 'L1',
  },
} as const;

interface IMascotChoice {
  id: string;
  name: string;
  kind: MascotKind;
  license: string;
  credit?: string;
}

export function rosterForEdition(edition: MascotEdition) {
  const models: Record<string, IMascotChoice> = {
    ...(edition === 'personal' ? MASCOT_LIVE2D_MODELS : {}),
    ...MASCOT_ILLUSTRATIONS,
  };
  for (const rig of Object.values(MASCOT_RIGS)) {
    if (
      isVrmManifest(rig) ? edition === 'personal' : rig.builds.includes(edition)
    ) {
      models[rig.id] = {
        id: rig.id,
        name: rig.name,
        kind: isVrmManifest(rig) ? 'vrm' : 'illustration',
        license: rig.license,
        ...(isVrmManifest(rig) && { credit: rig.credit }),
      };
    }
  }
  return models;
}

export const MASCOT_MODELS = rosterForEdition(MASCOT_EDITION);
export type MascotModelId = keyof typeof MASCOT_MODELS;
export function defaultMascotForEdition(edition: MascotEdition): MascotModelId {
  return edition === 'company' ? 'hoot' : 'hiyori';
}

export const DEFAULT_MASCOT_MODEL = defaultMascotForEdition(MASCOT_EDITION);

export function resolveMascotModel(
  value: unknown,
  edition = MASCOT_EDITION,
): MascotModelId {
  const models =
    edition === MASCOT_EDITION ? MASCOT_MODELS : rosterForEdition(edition);
  return typeof value === 'string' && Object.hasOwn(models, value)
    ? value
    : defaultMascotForEdition(edition);
}

export const MASCOT_KINDS: readonly MascotKind[] =
  MASCOT_EDITION === 'company'
    ? ['illustration']
    : [
        'live2d',
        'illustration',
        ...(Object.values(MASCOT_RIGS).some(isVrmManifest)
          ? ['vrm' as const]
          : []),
      ];

/**
 * Still image shown for a mascot in the settings gallery, relative to the
 * application root. Illustrations use their own artwork, and Live2D models use
 * a preview captured from the rendered model.
 */
export function getMascotPreviewPath(id: MascotModelId): string {
  if (Object.hasOwn(MASCOT_RIGS, id)) {
    return `assets/mascots/${id}/${MASCOT_RIGS[id].preview}`;
  }
  return MASCOT_MODELS[id].kind === 'live2d'
    ? `assets/mascots/previews/${id}.webp`
    : `assets/mascots/${id}.webp`;
}
