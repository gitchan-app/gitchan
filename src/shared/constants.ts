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

export const MASCOT_ILLUSTRATIONS = {
  sprout: { id: 'sprout', name: 'Sprout' },
  ember: { id: 'ember', name: 'Ember' },
  mochi: { id: 'mochi', name: 'Mochi' },
  bolt: { id: 'bolt', name: 'Bolt' },
  orbit: { id: 'orbit', name: 'Orbit' },
  cloud: { id: 'cloud', name: 'Cloud' },
  puddle: { id: 'puddle', name: 'Puddle' },
  nibble: { id: 'nibble', name: 'Nibble' },
  wink: { id: 'wink', name: 'Wink' },
} as const;

export const MASCOT_MODELS = {
  hiyori: { id: 'hiyori', name: 'Hiyori' },
  haru: { id: 'haru', name: 'Haru' },
  mao: { id: 'mao', name: 'Mao' },
  natori: { id: 'natori', name: 'Natori' },
  mark: { id: 'mark', name: 'Mark' },
  rice: { id: 'rice', name: 'Rice' },
  wanko: { id: 'wanko', name: 'Wanko' },
  ...MASCOT_ILLUSTRATIONS,
} as const;

export type MascotModelId = keyof typeof MASCOT_MODELS;
export const DEFAULT_MASCOT_MODEL: MascotModelId = 'hiyori';
