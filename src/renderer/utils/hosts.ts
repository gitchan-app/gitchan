import { Constants } from '../constants';
import type { Hostname } from '../types';

/**
 * The three kinds of GitHub host the app can talk to.
 *
 * GitHub.com and GHE.com data residency tenants are cloud hosts that serve
 * their API from a separate api subdomain. Every other host is treated as a
 * GitHub Enterprise Server instance that serves its API under the web host.
 */
export type GitHubHostKind = 'github.com' | 'ghe.com' | 'enterprise-server';

const GHE_DOT_COM_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.ghe\.com$/i;

const DNS_LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const TOP_LEVEL_LABEL = '[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?';
const IPV4_OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const HOSTNAME_PATTERN = new RegExp(
  `^((?:${DNS_LABEL}\\.)+${TOP_LEVEL_LABEL}|${IPV4_OCTET}(?:\\.${IPV4_OCTET}){3})(?::(\\d{1,5}))?$`,
  'i',
);
const MAX_DNS_NAME_LENGTH = 253;
const MAX_PORT = 65535;

export function isGitHubDotComHost(hostname: Hostname): boolean {
  return hostname?.toLowerCase() === Constants.DEFAULT_AUTH_OPTIONS.hostname;
}

export function isGheDotComHost(hostname: Hostname): boolean {
  return GHE_DOT_COM_PATTERN.test(hostname ?? '');
}

export function getHostKind(hostname: Hostname): GitHubHostKind {
  if (isGitHubDotComHost(hostname)) {
    return 'github.com';
  }

  if (isGheDotComHost(hostname)) {
    return 'ghe.com';
  }

  return 'enterprise-server';
}

/**
 * Accept a DNS name with any top level label, or an IPv4 address, each with
 * an optional port. Single label names are rejected on purpose.
 */
export function isValidHostname(hostname: Hostname): boolean {
  const match = HOSTNAME_PATTERN.exec(hostname ?? '');

  if (!match) {
    return false;
  }

  if (match[1].length > MAX_DNS_NAME_LENGTH) {
    return false;
  }

  if (match[2] !== undefined) {
    const port = Number(match[2]);
    if (port < 1 || port > MAX_PORT) {
      return false;
    }
  }

  return true;
}

/**
 * Clean up what a person typed in the hostname field.
 *
 * Removes surrounding spaces, a leading https scheme, trailing slashes and
 * the default https port, and lowercases the result.
 */
export function normalizeHostname(input: string): Hostname {
  return (input ?? '')
    .trim()
    .replace(/^https:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase()
    .replace(/:443$/, '') as Hostname;
}

/**
 * The https origin people use in a browser for this host.
 */
export function getWebBaseUrl(hostname: Hostname): URL {
  return new URL(`https://${hostname}`);
}

/**
 * REST API base URL, always ending with a slash.
 */
export function getRestApiBaseUrl(hostname: Hostname): URL {
  switch (getHostKind(hostname)) {
    case 'github.com':
      return new URL(Constants.GITHUB_API_BASE_URL);
    case 'ghe.com':
      return new URL(`https://api.${hostname.toLowerCase()}/`);
    default: {
      const url = getWebBaseUrl(hostname);
      url.pathname = '/api/v3/';
      return url;
    }
  }
}

export function getGraphQLApiUrl(hostname: Hostname): URL {
  switch (getHostKind(hostname)) {
    case 'github.com':
      return new URL(Constants.GITHUB_API_GRAPHQL_URL);
    case 'ghe.com':
      return new URL(`https://api.${hostname.toLowerCase()}/graphql`);
    default: {
      const url = getWebBaseUrl(hostname);
      url.pathname = '/api/graphql';
      return url;
    }
  }
}

/**
 * True only for an https link on the same web host as the account.
 *
 * Links that GitHub sends in response headers are checked with this before
 * the app offers to open them.
 */
export function isSameHostHttpsUrl(link: string, hostname: Hostname): boolean {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return false;
  }

  if (url.protocol !== 'https:' || url.username || url.password) {
    return false;
  }

  try {
    return url.host === getWebBaseUrl(hostname).host;
  } catch {
    return false;
  }
}
