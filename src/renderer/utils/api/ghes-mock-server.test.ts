import {
  GhesMockServer,
  GITHUB_CORS_ALLOW_HEADERS,
  mockRawNotification,
} from '../../__helpers__/ghes-mock-server';
import { mockGitHubEnterpriseServerAccount } from '../../__mocks__/account-mocks';
import { defaultSettings } from '../../context/defaults';
import type {
  Account,
  GitifyState,
  Hostname,
  Link,
  SettingsState,
} from '../../types';
import { refreshAccount } from '../auth/utils';
import { Errors } from '../errors';
import * as logger from '../logger';
import {
  clearEnrichedNotificationCache,
  getAllNotifications,
} from '../notifications/notifications';
import {
  fetchAuthenticatedUserDetails,
  listNotificationsForAuthenticatedUser,
  markNotificationThreadAsDone,
  markNotificationThreadAsRead,
} from './client';
import { determineFailureType } from './errors';
import {
  getActiveBackoff,
  getRateLimitKey,
  resetRateLimitState,
} from './rateLimit';
import { apiRequestAuth, clearConditionalRequestCache } from './request';

/**
 * The real URL builders always use https. This suite runs the same code
 * against a plain http stand in, so only the scheme is swapped here. The
 * https suite next to this file covers the unchanged builders.
 */
jest.mock('../hosts', () => {
  const actual = jest.requireActual('../hosts');
  const toHttp = (url: URL) => {
    url.protocol = 'http:';
    return url;
  };

  return {
    ...actual,
    getRestApiBaseUrl: (hostname: string) =>
      toHttp(actual.getRestApiBaseUrl(hostname)),
    getGraphQLApiUrl: (hostname: string) =>
      toHttp(actual.getGraphQLApiUrl(hostname)),
  };
});

const server = new GhesMockServer();
let account: Account;
let hostname: Hostname;

const listSettings: SettingsState = {
  ...defaultSettings,
  participating: false,
  fetchAllNotifications: true,
  detailedNotifications: false,
};

function state(settings: SettingsState = listSettings): GitifyState {
  return { auth: { accounts: [account] }, settings };
}

function notificationsUrl(): Link {
  return `${server.baseUrl}/api/v3/notifications?participating=false` as Link;
}

describe('GitHub Enterprise Server mock over http', () => {
  beforeAll(async () => {
    await server.start();
    hostname = `127.0.0.1:${server.port}` as Hostname;
    account = { ...mockGitHubEnterpriseServerAccount, hostname };
  });

  afterAll(async () => {
    await server.stop();
  });

  beforeEach(() => {
    jest.spyOn(logger, 'rendererLogError').mockImplementation();
    jest.spyOn(logger, 'rendererLogWarn').mockImplementation();
    jest.spyOn(logger, 'rendererLogInfo').mockImplementation();
    server.reset();
    server.notifications = [
      mockRawNotification('1', server.baseUrl),
      mockRawNotification('2', server.baseUrl),
    ];
  });

  afterEach(() => {
    jest.restoreAllMocks();
    clearConditionalRequestCache();
    clearEnrichedNotificationCache();
    resetRateLimitState();
  });

  it('lists notifications from the GHES REST path with only allowed headers', async () => {
    const response = await listNotificationsForAuthenticatedUser(
      account,
      listSettings,
    );

    expect(response.status).toBe(200);
    expect(response.data.map((n) => n.id)).toEqual(['1', '2']);
    expect(response.headers['x-poll-interval']).toBe('60');
    expect(response.headers['last-modified']).toBe(server.lastModified);

    const [request] = server.apiRequests();
    expect(request.method).toBe('GET');
    expect(request.path).toBe('/api/v3/notifications?participating=false');
    expect(request.headers.authorization).toBe('token decrypted');
    expect(request.headers['cache-control']).toBeUndefined();
    expect(request.headers['if-modified-since']).toBeUndefined();
  });

  it('sends only request headers that the GitHub CORS policy allows', async () => {
    await getAllNotifications(state());
    await markNotificationThreadAsRead('1', hostname, account.token);

    const allowed = GITHUB_CORS_ALLOW_HEADERS.map((h) => h.toLowerCase());
    for (const request of server.requests) {
      const asked = String(
        request.headers['access-control-request-headers'] ?? '',
      )
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);

      for (const header of asked) {
        expect(allowed).toContain(header);
      }
    }
  });

  it('keeps the list on 304 and sends If-Modified-Since', async () => {
    const first = await getAllNotifications(state());
    const second = await getAllNotifications(state());

    expect(first[0].notifications.map((n) => n.id)).toEqual(['1', '2']);
    expect(second[0].error).toBeNull();
    expect(second[0].notifications.map((n) => n.id)).toEqual(['1', '2']);

    const gets = server
      .apiRequests()
      .filter((r) => r.path.startsWith('/api/v3/notifications?'));
    expect(gets).toHaveLength(2);
    expect(gets[1].headers['if-modified-since']).toBe(server.lastModified);
  });

  it('returns a fresh list once Last-Modified changes', async () => {
    await getAllNotifications(state());

    server.notifications = [mockRawNotification('3', server.baseUrl)];
    server.lastModified = 'Tue, 01 Dec 2026 11:00:00 GMT';

    const result = await getAllNotifications(state());
    expect(result[0].notifications.map((n) => n.id)).toEqual(['3']);
  });

  it('does not bring back a thread marked read or done in the app on 304', async () => {
    await getAllNotifications(state());
    await markNotificationThreadAsRead('1', hostname, account.token);
    await markNotificationThreadAsDone('2', hostname, account.token);

    const result = await getAllNotifications(state());

    expect(result[0].notifications).toEqual([]);
    expect(server.apiRequests().map((r) => `${r.method} ${r.path}`)).toEqual([
      'GET /api/v3/notifications?participating=false',
      'PATCH /api/v3/notifications/threads/1',
      'DELETE /api/v3/notifications/threads/2',
      'GET /api/v3/notifications?participating=false',
    ]);
  });

  it('reports X-Poll-Interval to the poller', async () => {
    server.pollInterval = '180';

    const result = await getAllNotifications(state());

    expect(result[0].pollIntervalMs).toBe(180_000);
  });

  it('backs off after 429 with Retry-After and sends nothing until then', async () => {
    server.enqueue('GET', '/api/v3/notifications', {
      status: 429,
      headers: { 'Retry-After': '30' },
      body: { message: 'Too Many Requests' },
    });

    const before = Date.now();
    const first = await getAllNotifications(state());
    const second = await getAllNotifications(state());

    expect(first[0].error).toBe(Errors.RATE_LIMITED);
    expect(second[0].error).toBe(Errors.RATE_LIMITED);
    expect(server.apiRequests()).toHaveLength(1);

    const backoff = getActiveBackoff(
      getRateLimitKey(notificationsUrl(), account.token),
    );
    expect(backoff?.kind).toBe('secondary');
    expect(backoff?.until).toBeGreaterThanOrEqual(before + 30_000);
    expect(backoff?.until).toBeLessThanOrEqual(Date.now() + 30_000);
  });

  it('treats a secondary 403 with Retry-After as a rate limit', async () => {
    server.enqueue('GET', '/api/v3/notifications', {
      status: 403,
      headers: { 'Retry-After': '60', 'X-RateLimit-Remaining': '4321' },
      body: {
        message: 'You have exceeded a secondary rate limit.',
        documentation_url: 'https://docs.github.com/rest',
      },
    });

    const result = await getAllNotifications(state());

    expect(result[0].error).toBe(Errors.RATE_LIMITED);
    expect(
      getActiveBackoff(getRateLimitKey(notificationsUrl(), account.token))
        ?.kind,
    ).toBe('secondary');
  });

  it('treats a primary 403 as a rate limit until X-RateLimit-Reset', async () => {
    const reset = Math.floor(Date.now() / 1000) + 900;
    server.enqueue('GET', '/api/v3/notifications', {
      status: 403,
      headers: {
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(reset),
      },
      body: { message: 'API rate limit exceeded for user ID 1.' },
    });

    const result = await getAllNotifications(state());
    const backoff = getActiveBackoff(
      getRateLimitKey(notificationsUrl(), account.token),
    );

    expect(result[0].error).toBe(Errors.RATE_LIMITED);
    expect(backoff?.kind).toBe('primary');
    expect(backoff?.until).toBeGreaterThanOrEqual(reset * 1000 - 2_000);
    expect(backoff?.until).toBeLessThanOrEqual(reset * 1000 + 2_000);
  });

  it('shows the SSO authorization link from an SSO 403 on the same host', async () => {
    const ssoUrl = `https://${hostname}/orgs/octo/sso?authorization_request=abc`;
    server.enqueue('GET', '/api/v3/notifications', {
      status: 403,
      headers: { 'X-GitHub-SSO': `required; url=${ssoUrl}` },
      body: {
        message:
          'Resource protected by organization SAML enforcement. You must grant your Personal Access token access to this organization.',
      },
    });

    const result = await getAllNotifications(state());

    expect(result[0].error.title).toBe(Errors.SSO_REQUIRED.title);
    expect(result[0].error.action?.url).toBe(ssoUrl);
  });

  it('drops an SSO link that points somewhere else', async () => {
    server.enqueue('GET', '/api/v3/notifications', {
      status: 403,
      headers: {
        'X-GitHub-SSO': 'required; url=https://phish.example/orgs/octo/sso',
      },
      body: { message: 'Resource protected by organization SAML enforcement.' },
    });

    const result = await getAllNotifications(state());

    expect(result[0].error).toBe(Errors.SSO_REQUIRED);
    expect(result[0].error.action).toBeUndefined();
  });

  it('counts organizations hidden by SSO partial results', async () => {
    server.enqueue('GET', '/api/v3/notifications', {
      status: 200,
      headers: {
        'X-GitHub-SSO': 'partial-results; organizations=21955855,20582480',
      },
      body: [mockRawNotification('1', server.baseUrl)],
    });

    const result = await getAllNotifications(state());

    expect(result[0].error).toBeNull();
    expect(result[0].notifications).toHaveLength(1);
    expect(result[0].ssoHiddenOrganizationCount).toBe(2);
  });

  it.each([
    ['a proxy HTML page', 403, '<html><body>Blocked</body></html>'],
    ['an empty body', 403, undefined],
    ['a gateway error page', 502, '<html>Bad gateway</html>'],
  ])('handles %s without a message field', async (_name, status, body) => {
    server.enqueue('GET', '/api/v3/notifications', { status, body });

    const result = await getAllNotifications(state());

    expect(result[0].error).toBe(Errors.UNKNOWN);
  });

  it('reads /api/v3/user and classifies 401 without a body', async () => {
    const userUrl = `${server.baseUrl}/api/v3/user` as Link;

    const ok = await apiRequestAuth(userUrl, 'GET', account.token);
    expect(ok.data.login).toBe('octocat');
    expect(ok.headers['x-oauth-scopes']).toBe('notifications, read:user, repo');

    server.enqueue('GET', '/api/v3/user', { status: 401 });
    const failure = await apiRequestAuth(userUrl, 'GET', account.token).catch(
      (err) => err,
    );
    expect(determineFailureType(failure, hostname)).toBe(
      Errors.BAD_CREDENTIALS,
    );
  });

  it('refreshes the account through /api/graphql with readable scope headers', async () => {
    const details = await fetchAuthenticatedUserDetails(
      hostname,
      account.token,
    );
    expect(details.data.viewer.login).toBe('octocat');

    const refreshed = await refreshAccount({ ...account, user: null });
    expect(refreshed.user.login).toBe('octocat');
    expect(refreshed.hasRequiredScopes).toBe(true);

    const graphql = server
      .apiRequests()
      .filter((r) => r.path === '/api/graphql');
    expect(graphql.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps the enriched list on 304 without asking GraphQL again', async () => {
    const detailed = { ...listSettings, detailedNotifications: true };
    const graphqlCount = () =>
      server.apiRequests().filter((r) => r.path === '/api/graphql').length;

    const first = await getAllNotifications(state(detailed));
    const afterFirst = graphqlCount();
    const second = await getAllNotifications(state(detailed));

    expect(afterFirst).toBeGreaterThanOrEqual(1);
    expect(graphqlCount()).toBe(afterFirst);
    expect(second[0].notifications.map((n) => n.id)).toEqual(
      first[0].notifications.map((n) => n.id),
    );
    expect(second[0].notifications[0]).not.toBe(first[0].notifications[0]);
    expect(second[0].notifications[0].subject.labels).toEqual(['bug']);
    expect(second[0].notifications[0].subject.state).toBe('OPEN');

    server.lastModified = 'Tue, 01 Dec 2026 12:00:00 GMT';
    await getAllNotifications(state(detailed));
    expect(graphqlCount()).toBeGreaterThan(afterFirst);
  });

  it('enriches through /api/graphql and keeps REST working when GraphQL is limited', async () => {
    server.enqueue('POST', '/api/graphql', {
      status: 200,
      headers: {
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Resource': 'graphql',
      },
      body: {
        errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }],
      },
    });

    const detailed = { ...listSettings, detailedNotifications: true };
    const first = await getAllNotifications(state(detailed));
    const graphqlAfterFirst = server
      .apiRequests()
      .filter((r) => r.path === '/api/graphql').length;

    // A changed list makes the app try to enrich again.
    server.lastModified = 'Tue, 01 Dec 2026 12:00:00 GMT';
    const second = await getAllNotifications(state(detailed));
    const graphqlAfterSecond = server
      .apiRequests()
      .filter((r) => r.path === '/api/graphql').length;

    expect(first[0].error).toBeNull();
    expect(first[0].notifications.map((n) => n.id)).toEqual(['1', '2']);
    expect(second[0].error).toBeNull();
    expect(second[0].notifications.map((n) => n.id)).toEqual(['1', '2']);
    expect(graphqlAfterFirst).toBeGreaterThanOrEqual(1);
    expect(graphqlAfterSecond).toBe(graphqlAfterFirst);
  });
});
