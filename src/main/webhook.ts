import fs from 'node:fs';
import type { Server } from 'node:http';
import path from 'node:path';

import { app, clipboard, safeStorage, type WebContents } from 'electron';

import { EVENTS } from '../shared/events';
import { isLinux } from '../shared/platform';
import {
  DEFAULT_WEBHOOK_SETTINGS,
  isWebhookRepository,
  isWebhookRoute,
  normalizePublicOrigin,
  WEBHOOK_LOCAL_ORIGIN,
  type WebhookError,
  type WebhookSettings,
  type WebhookStatus,
  type WebhookUpdate,
  webhookPayloadUrl,
} from '../shared/webhook';

import { startWebhookReceiver } from './webhook-receiver';

const PORT = Number(new URL(WEBHOOK_LOCAL_ORIGIN).port);
const REFRESH_INTERVAL = 15_000;
const DELIVERY_SETTLE_TIME = 1_000;

let config: WebhookUpdate | null = null;
let receiver: Server | null = null;
let startupError: WebhookError | undefined;
let lastDeliveryAt: number | null = null;
let lastRefresh = 0;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let getWindow: (() => WebContents | undefined) | undefined;
let pending: Promise<void> = Promise.resolve();

function storagePath() {
  return path.join(app.getPath('userData'), 'github-webhook.bin');
}

function storageAvailable() {
  return (
    safeStorage.isEncryptionAvailable() &&
    (!isLinux() || safeStorage.getSelectedStorageBackend() !== 'basic_text')
  );
}

function status(error = startupError): WebhookStatus {
  const settings: WebhookSettings = config
    ? {
        enabled: config.enabled,
        publicOrigin: config.publicOrigin,
        route: config.route,
        repository: config.repository,
      }
    : DEFAULT_WEBHOOK_SETTINGS;

  return {
    settings,
    listening: receiver?.listening === true && settings.enabled,
    hasSecret: !!config?.secret,
    lastDeliveryAt,
    error,
  };
}

function validate(
  input: Partial<WebhookUpdate> | undefined,
): WebhookUpdate | WebhookError {
  if (
    !input ||
    typeof input.enabled !== 'boolean' ||
    typeof input.publicOrigin !== 'string'
  ) {
    return 'invalidAddress';
  }
  const publicOrigin = normalizePublicOrigin(input.publicOrigin);
  if (publicOrigin === null || publicOrigin.length > 250) {
    return 'invalidAddress';
  }
  if (typeof input.route !== 'string' || !isWebhookRoute(input.route.trim())) {
    return 'invalidRoute';
  }
  if (typeof input.repository !== 'string') {
    return 'invalidRepository';
  }
  const repository = input.repository.trim();
  if ((input.enabled || repository) && !isWebhookRepository(repository)) {
    return 'invalidRepository';
  }
  if (typeof input.secret !== 'string') {
    return 'invalidSecret';
  }
  const secret = input.secret || config?.secret || '';
  if (
    (input.enabled || secret) &&
    (secret.length < 16 || secret.length > 512 || /\s/.test(secret))
  ) {
    return 'invalidSecret';
  }
  return {
    enabled: input.enabled,
    publicOrigin,
    route: input.route.trim(),
    repository,
    secret,
  };
}

function stopReceiver() {
  clearTimeout(refreshTimer);
  refreshTimer = undefined;
  receiver?.close();
  receiver?.closeAllConnections();
  receiver = null;
}

function notifyRenderer(event: string, value?: number) {
  const window = getWindow?.();
  if (window && !window.isDestroyed()) {
    window.send(event, value);
  }
}

function onDelivery(event: string) {
  lastDeliveryAt = Date.now();
  notifyRenderer(EVENTS.WEBHOOK_DELIVERY, lastDeliveryAt);

  if (event !== 'ping' && !refreshTimer) {
    refreshTimer = setTimeout(
      () => {
        refreshTimer = undefined;
        lastRefresh = Date.now();
        notifyRenderer(EVENTS.WEBHOOK_REFRESH);
      },
      Math.max(
        DELIVERY_SETTLE_TIME,
        REFRESH_INTERVAL - (Date.now() - lastRefresh),
      ),
    );
  }
}

function listen() {
  return startWebhookReceiver(
    () => (config?.enabled ? config : null),
    onDelivery,
    PORT,
  );
}

function serialize<T>(work: () => Promise<T>): Promise<T> {
  const result = pending.then(work);
  pending = result.then(
    () => {},
    () => {},
  );
  return result;
}

export function setupWebhooks(getWebContents: () => WebContents | undefined) {
  getWindow = getWebContents;
  void serialize(async () => {
    try {
      if (!fs.existsSync(storagePath())) {
        return;
      }
      if (!storageAvailable()) {
        startupError = 'storage';
        return;
      }
      const saved = validate(
        JSON.parse(safeStorage.decryptString(fs.readFileSync(storagePath()))),
      );
      if (typeof saved === 'string') {
        startupError = saved;
        return;
      }
      config = saved;
    } catch {
      startupError = 'storage';
      return;
    }
    if (config.enabled) {
      try {
        receiver = await listen();
      } catch {
        startupError = 'listener';
      }
    }
  });
  app.on('before-quit', stopReceiver);
}

export async function getWebhookStatus() {
  await pending;
  return status();
}

export function saveWebhookSettings(input: WebhookUpdate) {
  return serialize(async () => {
    const next = validate(input);
    if (typeof next === 'string') {
      return status(next);
    }

    const needsListener = next.enabled && !receiver;
    if (needsListener) {
      try {
        receiver = await listen();
      } catch {
        return status('listener');
      }
    }

    try {
      if (!storageAvailable()) {
        throw new Error('Secure storage unavailable');
      }
      const file = storagePath();
      const tempFile = `${file}.tmp`;
      try {
        fs.writeFileSync(
          tempFile,
          safeStorage.encryptString(JSON.stringify(next)),
          { mode: 0o600 },
        );
        fs.renameSync(tempFile, file);
      } finally {
        fs.rmSync(tempFile, { force: true });
      }
    } catch {
      if (needsListener) {
        stopReceiver();
      }
      return status('storage');
    }

    if (
      !config ||
      config.enabled !== next.enabled ||
      config.publicOrigin !== next.publicOrigin ||
      config.route !== next.route ||
      config.repository !== next.repository ||
      config.secret !== next.secret
    ) {
      lastDeliveryAt = null;
    }
    config = next;
    startupError = undefined;
    if (!config.enabled) {
      stopReceiver();
    }
    return status();
  });
}

export async function copyWebhookAddress(kind: string) {
  const current = status();
  if (!current.listening) {
    return false;
  }
  const url =
    kind === 'public'
      ? webhookPayloadUrl(current.settings)
      : kind === 'local'
        ? WEBHOOK_LOCAL_ORIGIN + current.settings.route
        : '';
  if (!url) {
    return false;
  }
  try {
    await clipboard.writeText(url);
  } catch {
    return false;
  }
  return true;
}

export function resetWebhookSettings() {
  return serialize(async () => {
    try {
      fs.rmSync(storagePath(), { force: true });
    } catch {
      return status('storage');
    }
    config = null;
    startupError = undefined;
    lastDeliveryAt = null;
    stopReceiver();
    return status();
  });
}
