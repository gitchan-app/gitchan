const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  describePlan,
  macSigningPlan,
  main,
  updatePublishConfig,
  windowsSigningPlan,
} = require('./release-plan');

const AZURE = {
  AZURE_TENANT_ID: 'tenant',
  AZURE_CLIENT_ID: 'client',
  AZURE_CLIENT_SECRET: 'secret',
  AZURE_TRUSTED_SIGNING_ENDPOINT: 'https://weu.codesigning.azure.net',
  AZURE_TRUSTED_SIGNING_ACCOUNT: 'account',
  AZURE_TRUSTED_SIGNING_PROFILE: 'profile',
  WIN_PUBLISHER_NAME: 'Example Corp',
};

const API_KEY = {
  APPLE_API_KEY: '/tmp/key.p8',
  APPLE_API_KEY_ID: 'KEYID',
  APPLE_API_ISSUER: 'issuer',
};

const CERT = { CSC_LINK: 'base64', CSC_KEY_PASSWORD: 'password' };

describe('scripts/release-plan.js', () => {
  describe('macSigningPlan', () => {
    it('skips signing and notarization without a certificate', () => {
      const plan = macSigningPlan({});

      expect(plan.sign).toBe(false);
      expect(plan.notarize).toBe(false);
      expect(plan.problems).toEqual([]);
      expect(describePlan(plan)).toEqual([
        'macOS signing: off.',
        'macOS notarization: off.',
        'No Developer ID certificate (CSC_LINK or CSC_NAME), so the app is not signed or notarized.',
      ]);
    });

    it('treats blank values as not set', () => {
      expect(macSigningPlan({ CSC_LINK: '  ' }).sign).toBe(false);
    });

    it('signs and notarizes with a certificate and an API key', () => {
      const plan = macSigningPlan({ ...CERT, ...API_KEY });

      expect(plan).toMatchObject({
        sign: true,
        identitySource: 'CSC_LINK',
        notarize: true,
        notarizeMethod: 'api-key',
        problems: [],
      });
      expect(describePlan(plan)).toEqual([
        'macOS signing: on, identity from CSC_LINK.',
        'macOS notarization: on, api-key.',
      ]);
    });

    it('prefers the Apple ID method, like the builder does', () => {
      const plan = macSigningPlan({
        ...CERT,
        ...API_KEY,
        APPLE_ID: 'dev@example.com',
        APPLE_APP_SPECIFIC_PASSWORD: 'app-password',
        APPLE_TEAM_ID: 'ABCDE12345',
      });

      expect(plan.notarizeMethod).toBe('apple-id');
    });

    it('accepts a keychain identity and a keychain profile for local builds', () => {
      const plan = macSigningPlan({
        CSC_NAME: 'Example Corp (ABCDE12345)',
        APPLE_KEYCHAIN_PROFILE: 'gitchan-notary',
      });

      expect(plan).toMatchObject({
        sign: true,
        identitySource: 'CSC_NAME',
        notarizeMethod: 'keychain-profile',
      });
    });

    it('reports a certificate without its password', () => {
      const plan = macSigningPlan({ CSC_LINK: 'base64' });

      expect(plan.sign).toBe(false);
      expect(plan.problems).toEqual([
        'CSC_LINK is set but CSC_KEY_PASSWORD is empty.',
      ]);
    });

    it('reports partial notarization credentials', () => {
      expect(
        macSigningPlan({ ...CERT, APPLE_API_KEY_ID: 'KEYID' }).problems,
      ).toEqual([
        'API key notarization also needs APPLE_API_KEY, APPLE_API_ISSUER.',
      ]);
      expect(
        macSigningPlan({ ...CERT, APPLE_ID: 'dev@example.com' }).problems,
      ).toEqual([
        'Apple ID notarization also needs APPLE_APP_SPECIFIC_PASSWORD, APPLE_TEAM_ID.',
      ]);
    });

    it('signs without notarizing unless notarization is required', () => {
      expect(macSigningPlan(CERT)).toMatchObject({
        sign: true,
        notarize: false,
        problems: [],
      });
      expect(
        macSigningPlan({ ...CERT, GITCHAN_REQUIRE_NOTARIZATION: 'true' })
          .problems,
      ).toEqual([
        'The app would be signed but not notarized. Set notarization credentials.',
      ]);
    });

    it('ignores notarization credentials without a certificate', () => {
      const plan = macSigningPlan({
        ...API_KEY,
        GITCHAN_REQUIRE_NOTARIZATION: 'true',
      });

      expect(plan.notarize).toBe(false);
      expect(plan.problems).toEqual([]);
      expect(plan.notes).toContain(
        'Notarization credentials are set but ignored without a certificate.',
      );
    });

    it('fails an unsigned build only when signing is required', () => {
      expect(
        macSigningPlan({ GITCHAN_REQUIRE_SIGNING: 'true' }).problems,
      ).toEqual([
        'GITCHAN_REQUIRE_SIGNING is on, but there is no signing certificate.',
      ]);
      expect(macSigningPlan({ GITCHAN_REQUIRE_SIGNING: '' }).problems).toEqual(
        [],
      );
    });
  });

  describe('windowsSigningPlan', () => {
    it('skips signing without settings', () => {
      const plan = windowsSigningPlan({});

      expect(plan.sign).toBe(false);
      expect(plan.azureSignOptions).toBeNull();
      expect(describePlan(plan)[0]).toBe('Windows signing: off.');
    });

    it('signs with a certificate file and its password', () => {
      const plan = windowsSigningPlan({
        WIN_CSC_LINK: 'base64',
        WIN_CSC_KEY_PASSWORD: 'password',
      });

      expect(plan).toMatchObject({ sign: true, method: 'certificate-file' });
      expect(describePlan(plan)).toEqual([
        'Windows signing: on, certificate-file.',
      ]);
    });

    it('reports a certificate file without its password', () => {
      expect(windowsSigningPlan({ WIN_CSC_LINK: 'base64' }).problems).toEqual([
        'WIN_CSC_LINK is set but WIN_CSC_KEY_PASSWORD is empty.',
      ]);
    });

    it('builds Azure Trusted Signing options', () => {
      const plan = windowsSigningPlan(AZURE);

      expect(plan.method).toBe('azure-trusted-signing');
      expect(plan.azureSignOptions).toEqual({
        endpoint: 'https://weu.codesigning.azure.net',
        codeSigningAccountName: 'account',
        certificateProfileName: 'profile',
        publisherName: 'Example Corp',
      });
    });

    it('reports partial Azure settings', () => {
      const { WIN_PUBLISHER_NAME: _unused, ...partial } = AZURE;

      expect(windowsSigningPlan(partial).problems).toEqual([
        'Azure Trusted Signing also needs WIN_PUBLISHER_NAME.',
      ]);
    });

    it('rejects two signing methods at once', () => {
      const plan = windowsSigningPlan({
        ...AZURE,
        WIN_CSC_LINK: 'base64',
        WIN_CSC_KEY_PASSWORD: 'password',
      });

      expect(plan.sign).toBe(false);
      expect(plan.problems).toHaveLength(1);
    });

    it('fails an unsigned build only when signing is required', () => {
      expect(
        windowsSigningPlan({ GITCHAN_REQUIRE_SIGNING: '1' }).problems,
      ).toEqual([
        'GITCHAN_REQUIRE_SIGNING is on, but there are no Windows signing settings.',
      ]);
    });
  });

  describe('updatePublishConfig', () => {
    it('publishes to GitHub Releases by default', () => {
      expect(updatePublishConfig({})).toEqual({
        provider: 'github',
        owner: 'gitchan-app',
        repo: 'gitchan',
      });
    });

    it('uses a generic feed for a company mirror', () => {
      expect(
        updatePublishConfig({
          GITCHAN_UPDATE_FEED_URL: ' https://mirror.example.com/gitchan/ ',
        }),
      ).toEqual({
        provider: 'generic',
        url: 'https://mirror.example.com/gitchan/',
      });
    });

    it('rejects a feed that is not https', () => {
      expect(() =>
        updatePublishConfig({
          GITCHAN_UPDATE_FEED_URL: 'http://mirror.example.com/',
        }),
      ).toThrow('GITCHAN_UPDATE_FEED_URL must use https.');
      expect(() =>
        updatePublishConfig({ GITCHAN_UPDATE_FEED_URL: 'mirror' }),
      ).toThrow('GITCHAN_UPDATE_FEED_URL is not a valid URL.');
    });
  });

  describe('main', () => {
    const run = (argv, env) => {
      const lines = [];
      const code = main(argv, env, { log: (line) => lines.push(line) });
      return { code, lines };
    };

    it('prints the plan and succeeds outside GitHub Actions', () => {
      const { code, lines } = run(['mac'], {});

      expect(code).toBe(0);
      expect(lines[0]).toBe('[release-plan] macOS signing: off.');
      expect(lines.some((line) => line.startsWith('::'))).toBe(false);
    });

    it('adds a warning annotation and step outputs in GitHub Actions', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'release-plan-'));
      const outputFile = path.join(dir, 'output');
      try {
        const { code, lines } = run(['win'], {
          GITHUB_ACTIONS: 'true',
          GITHUB_OUTPUT: outputFile,
        });

        expect(code).toBe(0);
        expect(lines).toContain(
          '::warning title=Unsigned win build::This build is not signed. See scripts/release-plan.js for the settings it needs.',
        );
        expect(fs.readFileSync(outputFile, 'utf8')).toBe(
          'sign=false\nnotarize=false\n',
        );
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it('writes signing outputs for a signed build', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'release-plan-'));
      const outputFile = path.join(dir, 'output');
      try {
        const { code, lines } = run(['mac'], {
          ...CERT,
          ...API_KEY,
          GITHUB_ACTIONS: 'true',
          GITHUB_OUTPUT: outputFile,
        });

        expect(code).toBe(0);
        expect(lines.some((line) => line.startsWith('::warning'))).toBe(false);
        expect(fs.readFileSync(outputFile, 'utf8')).toBe(
          'sign=true\nnotarize=true\n',
        );
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it('fails with an error annotation when settings are incomplete', () => {
      const { code, lines } = run(['mac'], {
        CSC_LINK: 'base64',
        GITHUB_ACTIONS: 'true',
      });

      expect(code).toBe(1);
      expect(lines).toContain(
        '::error::CSC_LINK is set but CSC_KEY_PASSWORD is empty.',
      );
    });

    it('rejects an unknown platform', () => {
      expect(() => run(['linux'], {})).toThrow('Unknown platform linux');
    });
  });
});
