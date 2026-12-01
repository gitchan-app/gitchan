import {
  mockGitHubCloudAccount,
  mockGitHubEnterpriseServerAccount,
} from '../../__mocks__/account-mocks';
import type { Account, Hostname } from '../../types';
import {
  getGitHubSsoHeader,
  getSafeSsoAuthorizationUrl,
  getTokenAuthorizationSettingsUrl,
  parseGitHubSsoHeader,
} from './sso';

describe('renderer/utils/api/sso.ts', () => {
  describe('parseGitHubSsoHeader', () => {
    it('parses a required header with its link', () => {
      expect(
        parseGitHubSsoHeader(
          'required; url=https://github.com/orgs/octo-org/sso?authorization_request=AZSCKtL4U8yX1H3sCQIVnVgmjmon5fWxks5YrqhJgah0b2tlbl9pZM4EuMz4',
        ),
      ).toEqual({
        type: 'required',
        url: 'https://github.com/orgs/octo-org/sso?authorization_request=AZSCKtL4U8yX1H3sCQIVnVgmjmon5fWxks5YrqhJgah0b2tlbl9pZM4EuMz4',
      });
    });

    it('parses a required header without a link', () => {
      expect(parseGitHubSsoHeader('required')).toEqual({
        type: 'required',
        url: null,
      });
    });

    it('parses partial results with organization ids', () => {
      expect(
        parseGitHubSsoHeader(
          'partial-results; organizations=21955855,20582480',
        ),
      ).toEqual({
        type: 'partial-results',
        organizationIds: ['21955855', '20582480'],
      });
    });

    it('returns null for empty or unknown values', () => {
      expect(parseGitHubSsoHeader(undefined)).toBe(null);
      expect(parseGitHubSsoHeader('')).toBe(null);
      expect(parseGitHubSsoHeader('something-else; url=x')).toBe(null);
    });

    it('reads the header in any case', () => {
      expect(
        getGitHubSsoHeader({
          'X-GitHub-SSO': 'partial-results; organizations=1',
        }),
      ).toEqual({ type: 'partial-results', organizationIds: ['1'] });
    });
  });

  describe('getSafeSsoAuthorizationUrl', () => {
    const required = (url: string) => ({ type: 'required' as const, url });

    it('allows an https link on the account host', () => {
      expect(
        getSafeSsoAuthorizationUrl(
          required('https://ghe.example.com:8443/orgs/octo/sso?x=1'),
          'ghe.example.com:8443' as Hostname,
        ),
      ).toBe('https://ghe.example.com:8443/orgs/octo/sso?x=1');
    });

    it.each([
      ['http://github.com/orgs/octo/sso', 'github.com'],
      ['https://evil.example/orgs/octo/sso', 'github.com'],
      ['https://github.com/orgs/octo/sso', 'ghe.example.com'],
    ])('refuses %s for %s', (url, hostname) => {
      expect(
        getSafeSsoAuthorizationUrl(required(url), hostname as Hostname),
      ).toBe(null);
    });

    it('refuses without a host or a required header', () => {
      expect(
        getSafeSsoAuthorizationUrl(
          required('https://github.com/orgs/octo/sso'),
          undefined,
        ),
      ).toBe(null);
      expect(
        getSafeSsoAuthorizationUrl(
          { type: 'partial-results', organizationIds: [] },
          'github.com' as Hostname,
        ),
      ).toBe(null);
    });
  });

  describe('getTokenAuthorizationSettingsUrl', () => {
    it('links personal access tokens to the tokens page', () => {
      expect(
        getTokenAuthorizationSettingsUrl({
          ...mockGitHubEnterpriseServerAccount,
          hostname: 'ghe.example.com:8443' as Hostname,
        } as Account),
      ).toBe('https://ghe.example.com:8443/settings/tokens');
    });

    it('links app logins to the authorized applications page', () => {
      expect(
        getTokenAuthorizationSettingsUrl({
          ...mockGitHubCloudAccount,
          method: 'OAuth App',
        } as Account),
      ).toBe('https://github.com/settings/applications');
    });
  });
});
