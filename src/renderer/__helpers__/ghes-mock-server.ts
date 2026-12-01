import http from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';

/**
 * CORS lists copied from a real api.github.com preflight answer on
 * December 2, 2026, so the test client blocks request headers that GitHub
 * would block and hides response headers that GitHub would hide.
 */
export const GITHUB_CORS_ALLOW_HEADERS = [
  'Authorization',
  'Content-Type',
  'If-Match',
  'If-Modified-Since',
  'If-None-Match',
  'If-Unmodified-Since',
  'Accept-Encoding',
  'X-GitHub-OTP',
  'X-Requested-With',
  'User-Agent',
  'GraphQL-Features',
  'X-Github-Next-Global-ID',
  'X-GitHub-Api-Version',
];

export const GITHUB_CORS_EXPOSE_HEADERS = [
  'ETag',
  'Link',
  'Location',
  'Retry-After',
  'X-GitHub-OTP',
  'X-RateLimit-Limit',
  'X-RateLimit-Remaining',
  'X-RateLimit-Used',
  'X-RateLimit-Resource',
  'X-RateLimit-Reset',
  'X-OAuth-Scopes',
  'X-Accepted-OAuth-Scopes',
  'X-Poll-Interval',
  'X-GitHub-Media-Type',
  'X-GitHub-SSO',
  'X-GitHub-Request-Id',
  'Deprecation',
  'Sunset',
];

export interface MockResponse {
  status: number;
  headers?: Record<string, string>;
  /** Objects are sent as JSON, strings as they are. */
  body?: unknown;
}

export interface RecordedRequest {
  method: string;
  path: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}

export interface MockTls {
  key: string;
  cert: string;
}

export function mockRawNotification(id: string, baseUrl: string) {
  return {
    id,
    unread: true,
    reason: 'subscribed',
    updated_at: '2026-12-01T10:00:00Z',
    last_read_at: null,
    url: `${baseUrl}/api/v3/notifications/threads/${id}`,
    subscription_url: `${baseUrl}/api/v3/notifications/threads/${id}/subscription`,
    subject: {
      title: `Issue ${id}`,
      url: `${baseUrl}/api/v3/repos/octo/hello/issues/${id}`,
      latest_comment_url: null,
      type: 'Issue',
    },
    repository: {
      id: 1,
      name: 'hello',
      full_name: 'octo/hello',
      html_url: `${baseUrl}/octo/hello`,
      owner: {
        login: 'octo',
        avatar_url: `${baseUrl}/avatars/u/1`,
        type: 'Organization',
      },
    },
  };
}

/**
 * A small GitHub Enterprise Server stand in for tests.
 *
 * It answers the REST and GraphQL paths the app uses, behaves like GitHub
 * for conditional notification requests, and records every request. Tests
 * can queue one off answers per method and path.
 */
export class GhesMockServer {
  readonly requests: RecordedRequest[] = [];

  notifications: object[] = [];
  lastModified = 'Tue, 01 Dec 2026 10:00:00 GMT';
  pollInterval = '60';
  enterpriseVersion = '3.14.2';

  private server: http.Server | https.Server | null = null;
  private readonly queues = new Map<string, MockResponse[]>();
  private origin = '';

  get baseUrl(): string {
    return this.origin;
  }

  get port(): number {
    return (this.server?.address() as AddressInfo).port;
  }

  async start(tls?: MockTls): Promise<void> {
    const handler = (req: http.IncomingMessage, res: http.ServerResponse) =>
      this.handle(req, res);

    this.server = tls
      ? https.createServer({ key: tls.key, cert: tls.cert }, handler)
      : http.createServer(handler);

    await new Promise<void>((resolve) =>
      this.server.listen(0, '127.0.0.1', resolve),
    );

    this.origin = `${tls ? 'https' : 'http'}://127.0.0.1:${this.port}`;
  }

  async stop(): Promise<void> {
    if (!this.server) {
      return;
    }

    const server = this.server;
    this.server = null;
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  reset(): void {
    this.requests.length = 0;
    this.queues.clear();
    this.notifications = [];
    this.lastModified = 'Tue, 01 Dec 2026 10:00:00 GMT';
    this.pollInterval = '60';
  }

  enqueue(method: string, path: string, response: MockResponse): void {
    const key = `${method.toUpperCase()} ${path}`;
    const queue = this.queues.get(key) ?? [];
    queue.push(response);
    this.queues.set(key, queue);
  }

  /** Requests other than CORS preflights. */
  apiRequests(): RecordedRequest[] {
    return this.requests.filter((request) => request.method !== 'OPTIONS');
  }

  private handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      const method = (req.method ?? 'GET').toUpperCase();
      const url = new URL(req.url ?? '/', 'http://mock.invalid');

      this.requests.push({
        method,
        path: `${url.pathname}${url.search}`,
        headers: req.headers,
        body,
      });

      if (method === 'OPTIONS') {
        this.send(res, {
          status: 204,
          headers: {
            'Access-Control-Allow-Headers':
              GITHUB_CORS_ALLOW_HEADERS.join(', '),
            'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE',
            'Access-Control-Max-Age': '86400',
          },
        });
        return;
      }

      const queued = this.queues.get(`${method} ${url.pathname}`);
      if (queued?.length) {
        this.send(res, queued.shift());
        return;
      }

      this.send(res, this.defaultResponse(method, url.pathname, req, body));
    });
  }

  private defaultResponse(
    method: string,
    pathname: string,
    req: http.IncomingMessage,
    body: string,
  ): MockResponse {
    const rateHeaders = {
      'X-RateLimit-Limit': '5000',
      'X-RateLimit-Remaining': '4999',
      'X-RateLimit-Reset': String(Math.floor(Date.now() / 1000) + 3600),
      'X-RateLimit-Resource': 'core',
    };

    if (pathname === '/api/v3/notifications') {
      if (req.headers['if-modified-since'] === this.lastModified) {
        return {
          status: 304,
          headers: { ...rateHeaders, 'X-Poll-Interval': this.pollInterval },
        };
      }

      return {
        status: 200,
        headers: {
          ...rateHeaders,
          'Last-Modified': this.lastModified,
          'X-Poll-Interval': this.pollInterval,
        },
        body: method === 'HEAD' ? undefined : this.notifications,
      };
    }

    if (/^\/api\/v3\/notifications\/threads\/[^/]+$/.test(pathname)) {
      return { status: method === 'PATCH' ? 205 : 204, headers: rateHeaders };
    }

    if (pathname === '/api/v3/user') {
      return {
        status: 200,
        headers: {
          ...rateHeaders,
          'X-OAuth-Scopes': 'notifications, read:user, repo',
        },
        body: { login: 'octocat', id: 1 },
      };
    }

    if (pathname === '/api/graphql' && method === 'POST') {
      const isViewerQuery = body.includes('viewer');
      const issueNumber = this.getIssueQueryNumber(body);
      return {
        status: 200,
        headers: {
          ...rateHeaders,
          'X-RateLimit-Resource': 'graphql',
          'X-OAuth-Scopes': 'notifications, read:user, repo',
          'X-GitHub-Enterprise-Version': this.enterpriseVersion,
        },
        body: isViewerQuery
          ? {
              data: {
                viewer: {
                  id: 'U_1',
                  login: 'octocat',
                  name: 'Octo Cat',
                  avatarUrl: `${this.origin}/avatars/u/1`,
                },
              },
            }
          : issueNumber !== null
            ? { data: { repository: { issue: this.issue(issueNumber) } } }
            : { data: {} },
      };
    }

    return { status: 404, body: { message: 'Not Found' } };
  }

  private getIssueQueryNumber(body: string): number | null {
    try {
      const parsed = JSON.parse(body) as {
        query?: string;
        variables?: { number?: number };
      };
      return parsed.query?.includes('FetchIssueByNumber') &&
        typeof parsed.variables?.number === 'number'
        ? parsed.variables.number
        : null;
    } catch {
      return null;
    }
  }

  private issue(number: number) {
    return {
      __typename: 'Issue',
      number,
      title: `Issue ${number}`,
      url: `${this.origin}/octo/hello/issues/${number}`,
      state: 'OPEN',
      stateReason: null,
      milestone: null,
      author: {
        login: 'octo-reporter',
        htmlUrl: `${this.origin}/octo-reporter`,
        avatarUrl: `${this.origin}/avatars/u/2`,
        type: 'User',
      },
      comments: { totalCount: 0, nodes: [] },
      labels: { nodes: [{ name: 'bug' }] },
    };
  }

  private send(res: http.ServerResponse, response: MockResponse) {
    const headers: Record<string, string> = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Expose-Headers': GITHUB_CORS_EXPOSE_HEADERS.join(', '),
      ...(response.headers ?? {}),
    };

    let payload: string | undefined;
    if (typeof response.body === 'string') {
      payload = response.body;
      headers['Content-Type'] ??= 'text/html; charset=utf-8';
    } else if (response.body !== undefined) {
      payload = JSON.stringify(response.body);
      headers['Content-Type'] ??= 'application/json; charset=utf-8';
    }

    res.writeHead(response.status, headers);
    res.end(
      response.status === 204 || response.status === 304 ? undefined : payload,
    );
  }
}
