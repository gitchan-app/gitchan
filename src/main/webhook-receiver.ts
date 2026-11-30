import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';

export interface WebhookReceiverConfig {
  route: string;
  repository: string;
  secret: string;
}

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const SIGNATURE = /^sha256=([a-f0-9]{64})$/;

async function receive(
  request: IncomingMessage,
  response: ServerResponse,
  getConfig: () => WebhookReceiverConfig | null,
  onDelivery: (event: string) => void,
) {
  const config = getConfig();
  const reply = (status: number) => {
    response.writeHead(status, { Connection: 'close' }).end();
  };

  if (!config || request.url !== config.route) {
    return reply(404);
  }
  if (request.method !== 'POST') {
    return reply(405);
  }
  if (
    request.headers['content-type']?.split(';')[0].trim() !== 'application/json'
  ) {
    return reply(415);
  }

  const signature = request.headers['x-hub-signature-256'];
  const digest =
    typeof signature === 'string' && SIGNATURE.exec(signature)?.[1];
  if (!digest) {
    return reply(401);
  }

  const event = request.headers['x-github-event'];
  if (typeof event !== 'string' || !/^[a-z][a-z_]{0,63}$/.test(event)) {
    return reply(400);
  }

  if (Number(request.headers['content-length']) > MAX_BODY_BYTES) {
    return reply(413);
  }
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) {
      return reply(413);
    }
    chunks.push(chunk);
  }

  const body = Buffer.concat(chunks, length);
  const expected = createHmac('sha256', config.secret).update(body).digest();
  if (!timingSafeEqual(expected, Buffer.from(digest, 'hex'))) {
    return reply(401);
  }

  let repository: unknown;
  try {
    repository = JSON.parse(body.toString('utf8'))?.repository?.full_name;
  } catch {
    return reply(400);
  }

  if (
    typeof repository !== 'string' ||
    repository.toLowerCase() !== config.repository.toLowerCase() ||
    config !== getConfig()
  ) {
    return reply(403);
  }

  reply(event === 'ping' ? 200 : 202);
  onDelivery(event);
}

export async function startWebhookReceiver(
  getConfig: () => WebhookReceiverConfig | null,
  onDelivery: (event: string) => void,
  port: number,
) {
  const server = createServer(
    {
      requestTimeout: 8000,
      headersTimeout: 5000,
      connectionsCheckingInterval: 1000,
    },
    (request, response) => {
      void receive(request, response, getConfig, onDelivery).catch(() => {
        if (!response.headersSent && !response.destroyed) {
          response.writeHead(400, { Connection: 'close' }).end();
        }
      });
    },
  );
  server.maxConnections = 16;
  server.setTimeout(8000, (socket) => socket.destroy());
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => {
      server.off('error', reject);
      resolve();
    });
  });
  return server;
}
