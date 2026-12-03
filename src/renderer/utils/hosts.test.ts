import type { Hostname } from '../types';
import {
  getGraphQLApiUrl,
  getHostKind,
  getRestApiBaseUrl,
  getWebBaseUrl,
  isSameHostHttpsUrl,
  isValidHostname,
  normalizeHostname,
} from './hosts';

describe('renderer/utils/hosts.ts', () => {
  describe('host kind and API addresses', () => {
    it.each([
      // hostname, kind, REST base, GraphQL, web
      [
        'github.com',
        'github.com',
        'https://api.github.com/',
        'https://api.github.com/graphql',
        'https://github.com/',
      ],
      [
        'GitHub.com',
        'github.com',
        'https://api.github.com/',
        'https://api.github.com/graphql',
        'https://github.com/',
      ],
      [
        'acme.ghe.com',
        'ghe.com',
        'https://api.acme.ghe.com/',
        'https://api.acme.ghe.com/graphql',
        'https://acme.ghe.com/',
      ],
      [
        'Acme.GHE.com',
        'ghe.com',
        'https://api.acme.ghe.com/',
        'https://api.acme.ghe.com/graphql',
        'https://acme.ghe.com/',
      ],
      [
        'ghe.example.com',
        'enterprise-server',
        'https://ghe.example.com/api/v3/',
        'https://ghe.example.com/api/graphql',
        'https://ghe.example.com/',
      ],
      [
        'github.example.internal',
        'enterprise-server',
        'https://github.example.internal/api/v3/',
        'https://github.example.internal/api/graphql',
        'https://github.example.internal/',
      ],
      [
        'github.corp',
        'enterprise-server',
        'https://github.corp/api/v3/',
        'https://github.corp/api/graphql',
        'https://github.corp/',
      ],
      [
        'ghe.example.com:8443',
        'enterprise-server',
        'https://ghe.example.com:8443/api/v3/',
        'https://ghe.example.com:8443/api/graphql',
        'https://ghe.example.com:8443/',
      ],
      [
        '10.0.0.5',
        'enterprise-server',
        'https://10.0.0.5/api/v3/',
        'https://10.0.0.5/api/graphql',
        'https://10.0.0.5/',
      ],
      [
        '10.0.0.5:8443',
        'enterprise-server',
        'https://10.0.0.5:8443/api/v3/',
        'https://10.0.0.5:8443/api/graphql',
        'https://10.0.0.5:8443/',
      ],
      [
        'corp-github.com',
        'enterprise-server',
        'https://corp-github.com/api/v3/',
        'https://corp-github.com/api/graphql',
        'https://corp-github.com/',
      ],
      [
        'ghe.com.example.org',
        'enterprise-server',
        'https://ghe.com.example.org/api/v3/',
        'https://ghe.com.example.org/api/graphql',
        'https://ghe.com.example.org/',
      ],
    ])('%s', (hostname, kind, rest, graphql, web) => {
      const host = hostname as Hostname;

      expect(getHostKind(host)).toBe(kind);
      expect(getRestApiBaseUrl(host).toString()).toBe(rest);
      expect(getGraphQLApiUrl(host).toString()).toBe(graphql);
      expect(getWebBaseUrl(host).toString()).toBe(web);
    });

    it('should treat nested ghe.com names as enterprise server', () => {
      expect(getHostKind('a.b.ghe.com' as Hostname)).toBe('enterprise-server');
    });

    it('should never send an enterprise token to api.github.com', () => {
      for (const hostname of [
        'corp-github.com',
        'ghe.example.com:8443',
        'acme.ghe.com',
        'github.example.internal',
      ]) {
        expect(getRestApiBaseUrl(hostname as Hostname).host).not.toBe(
          'api.github.com',
        );
        expect(getGraphQLApiUrl(hostname as Hostname).host).not.toBe(
          'api.github.com',
        );
      }
    });
  });

  describe('isValidHostname', () => {
    it.each([
      'github.com',
      'github.example.co.kr',
      'github.example.internal',
      'github.example.company',
      'github.corp',
      'github.local',
      'ghe.example.com:8443',
      'ghe.example.com:1',
      'ghe.example.com:65535',
      '10.0.0.5',
      '255.255.255.255:443',
      'acme.ghe.com',
      'ghe.xn--3e0b707e',
    ])('accepts %s', (hostname) => {
      expect(isValidHostname(hostname as Hostname)).toBe(true);
    });

    it.each([
      '',
      'github',
      'localhost',
      'https://ghe.example.com',
      'ghe.example.com/',
      'ghe.example.com:0',
      'ghe.example.com:65536',
      'ghe.example.com:',
      '256.0.0.1',
      '10.0.0',
      'ghe_example.com',
      'ghe example.com',
      `${'a'.repeat(64)}.example.com`,
      '[::1]:8443',
    ])('rejects %s', (hostname) => {
      expect(isValidHostname(hostname as Hostname)).toBe(false);
    });
  });

  describe('normalizeHostname', () => {
    it.each([
      ['  GHE.Example.com  ', 'ghe.example.com'],
      ['https://ghe.example.com/', 'ghe.example.com'],
      ['HTTPS://ghe.example.com:443', 'ghe.example.com'],
      ['ghe.example.com:8443', 'ghe.example.com:8443'],
      ['http://ghe.example.com', 'http://ghe.example.com'],
    ])('%s becomes %s', (input, expected) => {
      expect(normalizeHostname(input)).toBe(expected);
    });
  });

  describe('isSameHostHttpsUrl', () => {
    it.each([
      [
        'https://github.com/orgs/octo/sso?authorization_request=x',
        'github.com',
      ],
      ['https://acme.ghe.com/enterprises/acme/sso', 'acme.ghe.com'],
      ['https://ghe.example.com:8443/orgs/octo/sso', 'ghe.example.com:8443'],
      ['https://ghe.example.com:443/orgs/octo/sso', 'ghe.example.com'],
    ])('accepts %s for %s', (link, hostname) => {
      expect(isSameHostHttpsUrl(link, hostname as Hostname)).toBe(true);
    });

    it.each([
      ['http://github.com/orgs/octo/sso', 'github.com'],
      ['https://evil.example/orgs/octo/sso', 'github.com'],
      ['https://github.com.evil.example/sso', 'github.com'],
      ['https://api.github.com/orgs/octo/sso', 'github.com'],
      ['https://ghe.example.com/orgs/octo/sso', 'ghe.example.com:8443'],
      ['https://user:pass@github.com/orgs/octo/sso', 'github.com'],
      ['javascript:alert(1)', 'github.com'],
      ['not a url', 'github.com'],
    ])('rejects %s for %s', (link, hostname) => {
      expect(isSameHostHttpsUrl(link, hostname as Hostname)).toBe(false);
    });
  });
});
