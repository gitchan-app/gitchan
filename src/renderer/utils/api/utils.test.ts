import type { AxiosResponse } from 'axios';

import type { Hostname } from '../../types';
import {
  getGitHubAPIBaseUrl,
  getGitHubGraphQLUrl,
  getNextURLFromLinkHeader,
  getPollIntervalMs,
  getResponseHeader,
} from './utils';

describe('renderer/utils/api/utils.ts', () => {
  describe('getGitHubAPIBaseUrl', () => {
    it('should generate a GitHub API url - non enterprise', () => {
      const result = getGitHubAPIBaseUrl('github.com' as Hostname);
      expect(result.toString()).toBe('https://api.github.com/');
    });

    it('should generate a GitHub API url - enterprise', () => {
      const result = getGitHubAPIBaseUrl('github.gitify.io' as Hostname);
      expect(result.toString()).toBe('https://github.gitify.io/api/v3/');
    });

    it('should keep the port of an enterprise host', () => {
      const result = getGitHubAPIBaseUrl('ghe.example.com:8443' as Hostname);
      expect(result.toString()).toBe('https://ghe.example.com:8443/api/v3/');
    });

    it('should use the api subdomain for GHE.com', () => {
      const result = getGitHubAPIBaseUrl('acme.ghe.com' as Hostname);
      expect(result.toString()).toBe('https://api.acme.ghe.com/');
    });
  });

  describe('getGitHubGraphQLUrl', () => {
    it('should generate a GitHub GraphQL url - non enterprise', () => {
      const result = getGitHubGraphQLUrl('github.com' as Hostname);
      expect(result.toString()).toBe('https://api.github.com/graphql');
    });

    it('should generate a GitHub GraphQL url - enterprise', () => {
      const result = getGitHubGraphQLUrl('github.gitify.io' as Hostname);
      expect(result.toString()).toBe('https://github.gitify.io/api/graphql');
    });

    it('should use the api subdomain for GHE.com', () => {
      const result = getGitHubGraphQLUrl('acme.ghe.com' as Hostname);
      expect(result.toString()).toBe('https://api.acme.ghe.com/graphql');
    });
  });

  describe('getResponseHeader', () => {
    it('should read headers in any case', () => {
      expect(
        getResponseHeader({ 'X-Poll-Interval': '60' }, 'x-poll-interval'),
      ).toBe('60');
      expect(getResponseHeader({ 'retry-after': 5 }, 'Retry-After')).toBe('5');
      expect(getResponseHeader(undefined, 'link')).toBeUndefined();
      expect(getResponseHeader({ link: null }, 'link')).toBeUndefined();
    });
  });

  describe('getPollIntervalMs', () => {
    it.each([
      [{ 'x-poll-interval': '60' }, 60_000],
      [{ 'X-Poll-Interval': ' 120 ' }, 120_000],
      [{ 'x-poll-interval': '86400' }, 3_600_000],
      [{ 'x-poll-interval': '0' }, null],
      [{ 'x-poll-interval': '-5' }, null],
      [{ 'x-poll-interval': 'soon' }, null],
      [{}, null],
      [undefined, null],
    ])('%p gives %p', (headers, expected) => {
      expect(getPollIntervalMs(headers)).toBe(expected);
    });
  });

  describe('getNextURLFromLinkHeader', () => {
    it('should parse next url from link header', () => {
      const mockResponse = {
        headers: {
          link: '<https://api.github.com/notifications?participating=false&page=2>; rel="next", <https://api.github.com/notifications?participating=false&page=2>; rel="last"',
        },
      };

      const result = getNextURLFromLinkHeader(
        mockResponse as unknown as AxiosResponse,
      );
      expect(result.toString()).toBe(
        'https://api.github.com/notifications?participating=false&page=2',
      );
    });

    it('should return null if no next url in link header', () => {
      const mockResponse = {
        headers: {
          link: '<https://api.github.com/notifications?participating=false&page=2>; rel="last"',
        },
      };

      const result = getNextURLFromLinkHeader(
        mockResponse as unknown as AxiosResponse,
      );
      expect(result).toBeNull();
    });

    it('should return null if no link header exists', () => {
      const mockResponse = {
        headers: {},
      };

      const result = getNextURLFromLinkHeader(
        mockResponse as unknown as AxiosResponse,
      );
      expect(result).toBeNull();
    });
  });
});
