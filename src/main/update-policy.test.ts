import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  checkMacSignature,
  DEFAULT_DOWNLOAD_PAGE_URL,
  DISABLE_UPDATES_ENV,
  decideUpdateMode,
  loadUpdatePolicy,
  macAppBundlePath,
  managedPolicyPath,
  type PolicyFileRead,
  parseCodesignDetails,
  readPolicyFile,
  resolveCompanyUpdatePolicy,
  resolveUpdatePolicy,
  type UpdatePolicy,
} from './update-policy';

jest.mock('node:child_process', () => ({
  execFile: jest.fn(),
}));

const MANAGED = '/managed/update-policy.json';
const USER = '/user/update-policy.json';

const missing = (filePath: string): PolicyFileRead => ({
  path: filePath,
  status: 'missing',
});

const ok = (filePath: string, data: unknown): PolicyFileRead => ({
  path: filePath,
  status: 'ok',
  data,
});

const resolve = (
  managed: PolicyFileRead = missing(MANAGED),
  user: PolicyFileRead = missing(USER),
  env: NodeJS.ProcessEnv = {},
) => resolveUpdatePolicy({ env, managed, user });

const basePolicy: UpdatePolicy = {
  enabled: true,
  channel: 'stable',
  feedUrl: null,
  downloadPageUrl: DEFAULT_DOWNLOAD_PAGE_URL,
  decidedBy: 'default',
  warnings: [],
};

describe('main/update-policy.ts', () => {
  describe('company mirror policy', () => {
    const mirror = 'https://updates.example.com/company/';

    it('stays off without a feed even if policy enables updates', () => {
      const policy = resolve(undefined, ok(USER, { autoUpdate: true }));
      expect(resolveCompanyUpdatePolicy(policy, {}, undefined).enabled).toBe(
        false,
      );
    });

    it('uses the build feed, with runtime environment and policy taking precedence', () => {
      const runtimeFeed = 'https://runtime.example.com/company/';
      const env = { GITCHAN_UPDATE_FEED_URL: runtimeFeed };
      const managed = resolve(ok(MANAGED, { feedUrl: mirror }));
      expect(resolveCompanyUpdatePolicy(basePolicy, {}, mirror)).toMatchObject({
        enabled: true,
        feedUrl: mirror,
        downloadPageUrl: mirror,
      });
      expect(resolveCompanyUpdatePolicy(basePolicy, env, mirror).feedUrl).toBe(
        runtimeFeed,
      );
      expect(
        resolveCompanyUpdatePolicy(managed, env, runtimeFeed).feedUrl,
      ).toBe(mirror);
    });

    it('keeps a configured mirror off when updates are disabled', () => {
      const env = { [DISABLE_UPDATES_ENV]: 'yes' };
      const policy = resolve(undefined, ok(USER, { feedUrl: mirror }), env);
      expect(resolveCompanyUpdatePolicy(policy, env, mirror)).toEqual(policy);
    });

    const rejectedFeeds = [
      'https://github.com/gitchan-app/gitchan/releases/latest/download/',
      'https://GitHub.COM.:8443/gitchan-app/gitchan/releases/',
      'https://api.github.com/repos/gitchan-app/gitchan/releases/',
      'https://Objects.GitHubUserContent.COM.:9443/releases/',
      'https://githubusercontent.com/',
      'https://gitchan-app.github.io/',
      'https://github.io/',
      'https://192.0.2.1/updates/',
      'https://0x7f000001/updates/',
      'https://[2001:db8::1]/updates/',
      'http://updates.example.com/company/',
      'https://user:secret@updates.example.com/company/',
    ];

    describe.each(['policy', 'environment'] as const)('%s feed', (source) => {
      function resolveFeed(feedUrl: string) {
        const env =
          source === 'environment' ? { GITCHAN_UPDATE_FEED_URL: feedUrl } : {};
        const policy =
          source === 'policy'
            ? resolve(undefined, ok(USER, { feedUrl }))
            : basePolicy;
        return resolveCompanyUpdatePolicy(policy, env, mirror);
      }

      it.each(rejectedFeeds)('stays off for %s', (url) => {
        expect(resolveFeed(url).enabled).toBe(false);
      });

      it('accepts a company HTTPS mirror with a port', () => {
        const feedUrl = 'https://updates.example.com:8443/company/';
        expect(resolveFeed(feedUrl)).toMatchObject({ enabled: true, feedUrl });
      });
    });

    it('rejects a blocked build feed and does not fall back after a blocked override', () => {
      expect(
        resolveCompanyUpdatePolicy(basePolicy, {}, rejectedFeeds[0]),
      ).toMatchObject({ enabled: false, feedUrl: null });
      const env = { GITCHAN_UPDATE_FEED_URL: mirror };
      const policy = resolve(
        undefined,
        ok(USER, { feedUrl: rejectedFeeds[0] }),
      );
      expect(resolveCompanyUpdatePolicy(policy, env, mirror)).toMatchObject({
        enabled: false,
        feedUrl: null,
      });
    });
  });

  describe('resolveUpdatePolicy', () => {
    it('turns updates on with the stable channel and GitHub feed by default', () => {
      expect(resolve()).toEqual(basePolicy);
    });

    it('reads every field from the user policy', () => {
      const policy = resolve(
        undefined,
        ok(USER, {
          autoUpdate: false,
          channel: 'prerelease',
          feedUrl: 'https://updates.example.com/gitchan/',
          downloadPageUrl: 'https://intranet.example.com/gitchan',
        }),
      );

      expect(policy).toEqual({
        enabled: false,
        channel: 'prerelease',
        feedUrl: 'https://updates.example.com/gitchan/',
        downloadPageUrl: 'https://intranet.example.com/gitchan',
        decidedBy: `user policy ${USER}`,
        warnings: [],
      });
    });

    it('lets the managed policy win over the user policy', () => {
      const policy = resolve(
        ok(MANAGED, {
          autoUpdate: true,
          feedUrl: 'https://mirror.example.com/gitchan/',
        }),
        ok(USER, {
          autoUpdate: false,
          channel: 'prerelease',
          feedUrl: 'https://other.example.com/',
        }),
      );

      expect(policy.enabled).toBe(true);
      expect(policy.decidedBy).toBe(`managed policy ${MANAGED}`);
      expect(policy.feedUrl).toBe('https://mirror.example.com/gitchan/');
      expect(policy.channel).toBe('prerelease');
    });

    it.each([
      '1',
      'true',
      'YES',
    ])('turns updates off when the environment variable is %s', (value) => {
      const policy = resolve(ok(MANAGED, { autoUpdate: true }), undefined, {
        [DISABLE_UPDATES_ENV]: value,
      });

      expect(policy.enabled).toBe(false);
      expect(policy.decidedBy).toBe(
        `environment variable ${DISABLE_UPDATES_ENV}`,
      );
    });

    it('ignores the environment variable when it is not a yes value', () => {
      const policy = resolve(undefined, undefined, {
        [DISABLE_UPDATES_ENV]: '0',
      });

      expect(policy.enabled).toBe(true);
    });

    it('turns updates off when a policy file cannot be read', () => {
      const policy = resolve({
        path: MANAGED,
        status: 'error',
        error: 'not valid JSON (Unexpected token)',
      });

      expect(policy.enabled).toBe(false);
      expect(policy.decidedBy).toBe(
        `managed policy ${MANAGED} could not be used`,
      );
      expect(policy.warnings).toEqual([
        `${MANAGED}: not valid JSON (Unexpected token). Updates are off until it is fixed.`,
      ]);
    });

    it.each([
      [{ autoUpdate: 'no' }, '"autoUpdate" must be true or false'],
      [{ channel: 'beta' }, '"channel" must be one of stable, prerelease'],
      [
        { feedUrl: 'http://mirror.example.com/' },
        '"feedUrl" must be an https URL',
      ],
      [{ feedUrl: 'not a url' }, '"feedUrl" must be an https URL'],
      [
        { downloadPageUrl: 'file:///tmp/x' },
        '"downloadPageUrl" must be an https URL',
      ],
    ])('turns updates off for an invalid field %j', (data, message) => {
      const policy = resolve(undefined, ok(USER, data));

      expect(policy.enabled).toBe(false);
      expect(policy.warnings).toEqual([
        `${USER}: ${message}. Updates are off until it is fixed.`,
      ]);
    });

    it('turns updates off when the policy is not an object', () => {
      const policy = resolve(undefined, ok(USER, ['autoUpdate']));

      expect(policy.enabled).toBe(false);
      expect(policy.warnings[0]).toContain('must be a JSON object');
    });

    it('warns about unknown fields but keeps going', () => {
      const policy = resolve(undefined, ok(USER, { autoUpdates: false }));

      expect(policy.enabled).toBe(true);
      expect(policy.warnings).toEqual([
        `${USER}: unknown field "autoUpdates" is ignored`,
      ]);
    });
  });

  describe('managedPolicyPath', () => {
    it('uses a system folder on each platform', () => {
      expect(managedPolicyPath('darwin', {})).toBe(
        '/Library/Application Support/GitChan/update-policy.json',
      );
      expect(managedPolicyPath('win32', { ProgramData: 'D:\\Data' })).toBe(
        'D:\\Data\\GitChan\\update-policy.json',
      );
      expect(managedPolicyPath('win32', {})).toBe(
        'C:\\ProgramData\\GitChan\\update-policy.json',
      );
      expect(managedPolicyPath('linux', {})).toBe(
        '/etc/gitchan/update-policy.json',
      );
    });
  });

  describe('reading policy files', () => {
    let dir: string;

    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gitchan-policy-'));
    });

    afterEach(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    });

    it('reports a missing file', () => {
      const filePath = path.join(dir, 'update-policy.json');
      expect(readPolicyFile(filePath)).toEqual({
        path: filePath,
        status: 'missing',
      });
    });

    it('parses a JSON file', () => {
      const filePath = path.join(dir, 'update-policy.json');
      fs.writeFileSync(filePath, '{"autoUpdate": false}');

      expect(readPolicyFile(filePath)).toEqual({
        path: filePath,
        status: 'ok',
        data: { autoUpdate: false },
      });
    });

    it('reports a file that is not JSON', () => {
      const filePath = path.join(dir, 'update-policy.json');
      fs.writeFileSync(filePath, '{autoUpdate: false');

      const read = readPolicyFile(filePath);
      expect(read.status).toBe('error');
      expect(read.status === 'error' && read.error).toMatch(/^not valid JSON/);
    });

    it('reports a path that cannot be read as a file', () => {
      const read = readPolicyFile(dir);
      expect(read.status).toBe('error');
    });

    it('loads the user policy from the app data folder', () => {
      fs.writeFileSync(
        path.join(dir, 'update-policy.json'),
        JSON.stringify({ autoUpdate: false }),
      );

      const policy = loadUpdatePolicy({
        platform: 'linux',
        env: {},
        userDataPath: dir,
      });

      expect(policy.enabled).toBe(false);
      expect(policy.decidedBy).toBe(
        `user policy ${path.join(dir, 'update-policy.json')}`,
      );
    });
  });

  describe('macOS signature', () => {
    it('treats a Developer ID signature as signed', () => {
      const output = [
        'Executable=/Applications/GitChan.app/Contents/MacOS/GitChan',
        'Authority=Developer ID Application: Example Corp (ABCDE12345)',
        'TeamIdentifier=ABCDE12345',
      ].join('\n');

      expect(parseCodesignDetails(output)).toEqual({
        signed: true,
        teamId: 'ABCDE12345',
      });
    });

    it('treats an ad hoc signature as unsigned', () => {
      const output = ['Signature=adhoc', 'TeamIdentifier=not set'].join('\n');

      expect(parseCodesignDetails(output)).toEqual({
        signed: false,
        teamId: null,
      });
    });

    it('treats a bundle with no signature as unsigned', () => {
      expect(
        parseCodesignDetails(
          '/Applications/GitChan.app: code object is not signed at all',
        ),
      ).toEqual({ signed: false, teamId: null });
    });

    it('finds the app bundle from the executable path', () => {
      expect(
        macAppBundlePath('/Applications/GitChan.app/Contents/MacOS/GitChan'),
      ).toBe('/Applications/GitChan.app');
    });

    it('runs codesign on the bundle and reads its error output', async () => {
      (execFile as unknown as jest.Mock).mockImplementation(
        (_file, _args, callback) => {
          callback(null, '', 'TeamIdentifier=ABCDE12345\n');
        },
      );

      await expect(
        checkMacSignature('/Applications/GitChan.app'),
      ).resolves.toEqual({ signed: true, teamId: 'ABCDE12345' });
      expect(execFile).toHaveBeenCalledWith(
        '/usr/bin/codesign',
        ['-dv', '--verbose=2', '/Applications/GitChan.app'],
        expect.any(Function),
      );
    });

    it('treats a codesign failure as unsigned', async () => {
      (execFile as unknown as jest.Mock).mockImplementation(
        (_file, _args, callback) => {
          callback(new Error('exit 1'), '', 'code object is not signed at all');
        },
      );

      await expect(
        checkMacSignature('/Applications/GitChan.app'),
      ).resolves.toEqual({ signed: false, teamId: null });
    });
  });

  describe('decideUpdateMode', () => {
    const signed = { signed: true, teamId: 'ABCDE12345' };
    const unsigned = { signed: false, teamId: null };

    it('is off when the policy turns updates off', () => {
      expect(
        decideUpdateMode({ ...basePolicy, enabled: false }, 'darwin', signed),
      ).toBe('off');
    });

    it('only announces updates on an unsigned macOS app', () => {
      expect(decideUpdateMode(basePolicy, 'darwin', unsigned)).toBe('notify');
      expect(decideUpdateMode(basePolicy, 'darwin', null)).toBe('notify');
    });

    it('updates automatically on a signed macOS app', () => {
      expect(decideUpdateMode(basePolicy, 'darwin', signed)).toBe('auto');
    });

    it('updates automatically on Windows and Linux', () => {
      expect(decideUpdateMode(basePolicy, 'win32', null)).toBe('auto');
      expect(decideUpdateMode(basePolicy, 'linux', null)).toBe('auto');
    });
  });
});
