import { createHmac } from 'node:crypto';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';

import { DEFAULT_WEBHOOK_SETTINGS } from '../shared/webhook';

import { startWebhookReceiver } from './webhook-receiver';

describe('GitHub webhook receiver', () => {
  it('routes the saved path and accepts only signed deliveries for the configured repository', async () => {
    const secret = 'fixture-secret-for-webhooks';
    let config = {
      route: DEFAULT_WEBHOOK_SETTINGS.route,
      repository: 'example/widgets',
      secret,
    };
    const onDelivery = jest.fn();
    const server = await startWebhookReceiver(() => config, onDelivery, 0);
    const { port } = server.address() as AddressInfo;

    function post(
      path: string,
      event: string,
      repository: string,
      signingKey = secret,
    ) {
      const body = JSON.stringify({ repository: { full_name: repository } });
      const digest = createHmac('sha256', signingKey)
        .update(body)
        .digest('hex');

      return new Promise<number>((resolve, reject) => {
        const outgoing = request(
          {
            hostname: '127.0.0.1',
            port,
            path,
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(body),
              'X-GitHub-Event': event,
              'X-Hub-Signature-256': `sha256=${digest}`,
            },
          },
          (response) => {
            response.resume();
            response.on('end', () => resolve(response.statusCode));
          },
        );
        outgoing.on('error', reject);
        outgoing.end(body);
      });
    }

    try {
      const defaultRoute = config.route;
      expect(await post(defaultRoute, 'ping', 'Example/Widgets')).toBe(200);

      config = { ...config, route: '/teams/design/github-events' };
      expect(await post(defaultRoute, 'issues', 'example/widgets')).toBe(404);
      expect(
        await post(config.route, 'issues', 'example/widgets', 'wrong-key'),
      ).toBe(401);
      expect(await post(config.route, 'issues', 'example/other')).toBe(403);
      expect(await post(config.route, 'issues', 'example/widgets')).toBe(202);
      expect(onDelivery.mock.calls).toEqual([['ping'], ['issues']]);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
