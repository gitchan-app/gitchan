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
export type MascotKind = 'live2d' | 'illustration';

export const MASCOT_LIVE2D_MODELS = {
  hiyori: { id: 'hiyori', name: 'Hiyori', kind: 'live2d' },
  haru: { id: 'haru', name: 'Haru', kind: 'live2d' },
  mao: { id: 'mao', name: 'Mao', kind: 'live2d' },
  natori: { id: 'natori', name: 'Natori', kind: 'live2d' },
  mark: { id: 'mark', name: 'Mark', kind: 'live2d' },
  rice: { id: 'rice', name: 'Rice', kind: 'live2d' },
  wanko: { id: 'wanko', name: 'Wanko', kind: 'live2d' },
} as const;

export const MASCOT_ILLUSTRATIONS = {
  sprout: { id: 'sprout', name: 'Sprout', kind: 'illustration' },
  ember: { id: 'ember', name: 'Ember', kind: 'illustration' },
  mochi: { id: 'mochi', name: 'Mochi', kind: 'illustration' },
  bolt: { id: 'bolt', name: 'Bolt', kind: 'illustration' },
  orbit: { id: 'orbit', name: 'Orbit', kind: 'illustration' },
  cloud: { id: 'cloud', name: 'Cloud', kind: 'illustration' },
  puddle: { id: 'puddle', name: 'Puddle', kind: 'illustration' },
  nibble: { id: 'nibble', name: 'Nibble', kind: 'illustration' },
  wink: { id: 'wink', name: 'Wink', kind: 'illustration' },
  hoot: { id: 'hoot', name: 'Hoot', kind: 'illustration' },
  patch: { id: 'patch', name: 'Patch', kind: 'illustration' },
  maple: { id: 'maple', name: 'Maple', kind: 'illustration' },
  shelly: { id: 'shelly', name: 'Shelly', kind: 'illustration' },
  comet: { id: 'comet', name: 'Comet', kind: 'illustration' },
  bramble: { id: 'bramble', name: 'Bramble', kind: 'illustration' },
} as const;

/**
 * Every selectable mascot in display order. The settings gallery, the tray
 * menu, the mascot context menu and saved state validation all read this one
 * roster, so a character can never be missing from one of them.
 */
export const MASCOT_MODELS = {
  ...MASCOT_LIVE2D_MODELS,
  ...MASCOT_ILLUSTRATIONS,
} as const;

export type MascotModelId = keyof typeof MASCOT_MODELS;
export const DEFAULT_MASCOT_MODEL: MascotModelId = 'hiyori';

/** Gallery sections, in display order. */
export const MASCOT_KINDS: readonly MascotKind[] = ['live2d', 'illustration'];

/**
 * Still image shown for a mascot in the settings gallery, relative to the
 * application root. Illustrations use their own artwork, and Live2D models use
 * a preview captured from the rendered model.
 */
export function getMascotPreviewPath(id: MascotModelId): string {
  return MASCOT_MODELS[id].kind === 'live2d'
    ? `assets/mascots/previews/${id}.webp`
    : `assets/mascots/${id}.webp`;
}
