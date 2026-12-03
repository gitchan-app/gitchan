import type { Account, Hostname, Link } from '../../types';
import { getWebBaseUrl, isSameHostHttpsUrl } from '../hosts';
import { getResponseHeader } from './utils';

/**
 * Parsed form of the GitHub SAML single sign on response header.
 *
 * Required means the token must be authorized for an organization before
 * this request can succeed. Partial results means a list response left out
 * items from organizations the token is not authorized for.
 */
export type GitHubSsoHeader =
  | { type: 'required'; url: string | null }
  | { type: 'partial-results'; organizationIds: string[] };

export function parseGitHubSsoHeader(
  value: string | undefined,
): GitHubSsoHeader | null {
  if (!value) {
    return null;
  }

  const directive = value.split(';')[0].trim().toLowerCase();

  if (directive === 'required') {
    const match = /(?:^|;)\s*url=(\S+)/i.exec(value);
    return { type: 'required', url: match ? match[1] : null };
  }

  if (directive === 'partial-results') {
    const match = /(?:^|;)\s*organizations=([^;]*)/i.exec(value);
    const organizationIds = match
      ? match[1]
          .split(',')
          .map((id) => id.trim())
          .filter((id) => id.length > 0)
      : [];
    return { type: 'partial-results', organizationIds };
  }

  return null;
}

export function getGitHubSsoHeader(headers: unknown): GitHubSsoHeader | null {
  return parseGitHubSsoHeader(getResponseHeader(headers, 'x-github-sso'));
}

/**
 * The authorization link from a required header, only when it is an https
 * link on the same GitHub host as the account.
 */
export function getSafeSsoAuthorizationUrl(
  header: GitHubSsoHeader | null,
  hostname: Hostname | undefined,
): Link | null {
  if (header?.type !== 'required' || !header.url || !hostname) {
    return null;
  }

  return isSameHostHttpsUrl(header.url, hostname) ? (header.url as Link) : null;
}

/**
 * Settings page where a person can authorize the token for SAML single sign
 * on organizations.
 */
export function getTokenAuthorizationSettingsUrl(account: Account): Link {
  const url = getWebBaseUrl(account.hostname);
  url.pathname =
    account.method === 'Personal Access Token'
      ? '/settings/tokens'
      : '/settings/applications';
  return url.toString() as Link;
}
