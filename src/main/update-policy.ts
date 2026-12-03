import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { APPLICATION } from '../shared/constants';

import { companyUpdateFeed } from '../../scripts/company-update-feed.cjs';

/**
 * Update policy.
 *
 * An administrator can place a managed policy file on the computer, and a
 * user can place one in the app data folder. Fields in the managed file win.
 * An environment variable can only turn updates off. A policy file that
 * cannot be read turns updates off, so a typo never turns them back on.
 */

export type UpdateChannel = 'stable' | 'prerelease';

/**
 * How the updater behaves.
 * auto checks, downloads and offers to install.
 * notify checks and tells the user, but never downloads or installs.
 * off makes no update requests at all.
 */
export type UpdateMode = 'auto' | 'notify' | 'off';

export interface UpdatePolicy {
  enabled: boolean;
  channel: UpdateChannel;
  feedUrl: string | null;
  downloadPageUrl: string;
  /** Where the enabled or disabled decision came from, for logs and dialogs. */
  decidedBy: string;
  warnings: string[];
}

export type PolicyFileRead =
  | { path: string; status: 'missing' }
  | { path: string; status: 'error'; error: string }
  | { path: string; status: 'ok'; data: unknown };

export interface MacSignature {
  signed: boolean;
  teamId: string | null;
}

export const POLICY_FILE_NAME = 'update-policy.json';

export const DISABLE_UPDATES_ENV = 'GITCHAN_DISABLE_AUTO_UPDATE';

export const DEFAULT_DOWNLOAD_PAGE_URL = `https://github.com/${APPLICATION.REPO_SLUG}/releases`;

const KNOWN_FIELDS = ['autoUpdate', 'channel', 'feedUrl', 'downloadPageUrl'];

const CHANNELS: UpdateChannel[] = ['stable', 'prerelease'];

interface PolicyFields {
  autoUpdate?: boolean;
  channel?: UpdateChannel;
  feedUrl?: string;
  downloadPageUrl?: string;
}

/**
 * The managed policy location for each platform. An administrator creates
 * the file and keeps users from changing it.
 */
export function managedPolicyPath(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
): string {
  if (platform === 'darwin') {
    return path.posix.join(
      '/Library/Application Support',
      APPLICATION.NAME,
      POLICY_FILE_NAME,
    );
  }

  if (platform === 'win32') {
    return path.win32.join(
      env.ProgramData || 'C:\\ProgramData',
      APPLICATION.NAME,
      POLICY_FILE_NAME,
    );
  }

  return path.posix.join('/etc', 'gitchan', POLICY_FILE_NAME);
}

export function readPolicyFile(filePath: string): PolicyFileRead {
  let text: string;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return { path: filePath, status: 'missing' };
    }
    return { path: filePath, status: 'error', error: (err as Error).message };
  }

  try {
    return { path: filePath, status: 'ok', data: JSON.parse(text) };
  } catch (err) {
    return {
      path: filePath,
      status: 'error',
      error: `not valid JSON (${(err as Error).message})`,
    };
  }
}

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Checks one policy file. Returns the fields it sets, or the reasons it was
 * rejected. Unknown fields only add a warning.
 */
function parsePolicyFields(read: PolicyFileRead): {
  fields: PolicyFields;
  errors: string[];
  warnings: string[];
} {
  const warnings: string[] = [];

  if (read.status === 'missing') {
    return { fields: {}, errors: [], warnings };
  }

  if (read.status === 'error') {
    return { fields: {}, errors: [read.error], warnings };
  }

  const data = read.data;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { fields: {}, errors: ['must be a JSON object'], warnings };
  }

  const raw = data as Record<string, unknown>;
  const fields: PolicyFields = {};
  const errors: string[] = [];

  for (const key of Object.keys(raw)) {
    if (!KNOWN_FIELDS.includes(key)) {
      warnings.push(`${read.path}: unknown field "${key}" is ignored`);
    }
  }

  if (raw.autoUpdate !== undefined) {
    if (typeof raw.autoUpdate === 'boolean') {
      fields.autoUpdate = raw.autoUpdate;
    } else {
      errors.push('"autoUpdate" must be true or false');
    }
  }

  if (raw.channel !== undefined) {
    if (CHANNELS.includes(raw.channel as UpdateChannel)) {
      fields.channel = raw.channel as UpdateChannel;
    } else {
      errors.push(`"channel" must be one of ${CHANNELS.join(', ')}`);
    }
  }

  if (raw.feedUrl !== undefined) {
    if (isHttpsUrl(raw.feedUrl)) {
      fields.feedUrl = raw.feedUrl;
    } else {
      errors.push('"feedUrl" must be an https URL');
    }
  }

  if (raw.downloadPageUrl !== undefined) {
    if (isHttpsUrl(raw.downloadPageUrl)) {
      fields.downloadPageUrl = raw.downloadPageUrl;
    } else {
      errors.push('"downloadPageUrl" must be an https URL');
    }
  }

  return { fields, errors, warnings };
}

export function resolveUpdatePolicy(sources: {
  env: NodeJS.ProcessEnv;
  managed: PolicyFileRead;
  user: PolicyFileRead;
}): UpdatePolicy {
  const managed = parsePolicyFields(sources.managed);
  const user = parsePolicyFields(sources.user);
  const warnings = [...managed.warnings, ...user.warnings];

  const policy: UpdatePolicy = {
    enabled: true,
    channel: managed.fields.channel ?? user.fields.channel ?? 'stable',
    feedUrl: managed.fields.feedUrl ?? user.fields.feedUrl ?? null,
    downloadPageUrl:
      managed.fields.downloadPageUrl ??
      user.fields.downloadPageUrl ??
      DEFAULT_DOWNLOAD_PAGE_URL,
    decidedBy: 'default',
    warnings,
  };

  const envValue = sources.env[DISABLE_UPDATES_ENV]?.trim().toLowerCase();
  if (envValue && ['1', 'true', 'yes'].includes(envValue)) {
    return {
      ...policy,
      enabled: false,
      decidedBy: `environment variable ${DISABLE_UPDATES_ENV}`,
    };
  }

  for (const [label, read, parsed] of [
    ['managed policy', sources.managed, managed],
    ['user policy', sources.user, user],
  ] as const) {
    if (parsed.errors.length > 0) {
      return {
        ...policy,
        enabled: false,
        decidedBy: `${label} ${read.path} could not be used`,
        warnings: [
          ...warnings,
          `${read.path}: ${parsed.errors.join('; ')}. Updates are off until it is fixed.`,
        ],
      };
    }
  }

  if (managed.fields.autoUpdate !== undefined) {
    return {
      ...policy,
      enabled: managed.fields.autoUpdate,
      decidedBy: `managed policy ${sources.managed.path}`,
    };
  }

  if (user.fields.autoUpdate !== undefined) {
    return {
      ...policy,
      enabled: user.fields.autoUpdate,
      decidedBy: `user policy ${sources.user.path}`,
    };
  }

  return policy;
}

export function resolveCompanyUpdatePolicy(
  policy: UpdatePolicy,
  env: NodeJS.ProcessEnv,
  packagedFeedUrl: unknown,
): UpdatePolicy {
  if (!policy.enabled) {
    return policy;
  }

  const configuredFeed =
    policy.feedUrl ?? (env.GITCHAN_UPDATE_FEED_URL?.trim() || packagedFeedUrl);
  const feed = companyUpdateFeed(configuredFeed);
  if (!feed) {
    return {
      ...policy,
      enabled: false,
      feedUrl: null,
      decidedBy: configuredFeed
        ? 'company update feed rejected (requires an HTTPS mirror hostname outside public GitHub)'
        : 'company edition has no update mirror configured',
    };
  }

  return {
    ...policy,
    feedUrl: feed.href,
    downloadPageUrl:
      policy.downloadPageUrl === DEFAULT_DOWNLOAD_PAGE_URL
        ? feed.href
        : policy.downloadPageUrl,
  };
}

export function loadUpdatePolicy(options: {
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  userDataPath: string;
  company?: { packagedFeedUrl: unknown };
}): UpdatePolicy {
  const policy = resolveUpdatePolicy({
    env: options.env,
    managed: readPolicyFile(managedPolicyPath(options.platform, options.env)),
    user: readPolicyFile(path.join(options.userDataPath, POLICY_FILE_NAME)),
  });
  return options.company
    ? resolveCompanyUpdatePolicy(
        policy,
        options.env,
        options.company.packagedFeedUrl,
      )
    : policy;
}

/**
 * Squirrel.Mac only installs an update when the running app carries a real
 * team signature. Ad hoc and unsigned builds have no team identifier.
 */
export function parseCodesignDetails(output: string): MacSignature {
  const match = /^TeamIdentifier=(.+)$/m.exec(output);
  const teamId = match ? match[1].trim() : null;

  if (!teamId || teamId === 'not set') {
    return { signed: false, teamId: null };
  }

  return { signed: true, teamId };
}

/** The app bundle that contains the running executable. */
export function macAppBundlePath(exePath: string): string {
  return path.resolve(exePath, '..', '..', '..');
}

export function checkMacSignature(
  appBundlePath: string,
): Promise<MacSignature> {
  return new Promise((resolve) => {
    execFile(
      '/usr/bin/codesign',
      ['-dv', '--verbose=2', appBundlePath],
      (_error, stdout, stderr) => {
        // codesign prints the details on stderr and exits non zero when the
        // bundle is not signed at all, which parses as unsigned.
        resolve(parseCodesignDetails(`${stdout}\n${stderr}`));
      },
    );
  });
}

export function decideUpdateMode(
  policy: UpdatePolicy,
  platform: NodeJS.Platform,
  macSignature: MacSignature | null,
): UpdateMode {
  if (!policy.enabled) {
    return 'off';
  }

  if (platform === 'darwin' && !macSignature?.signed) {
    return 'notify';
  }

  return 'auto';
}
