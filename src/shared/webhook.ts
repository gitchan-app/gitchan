export const WEBHOOK_LOCAL_ORIGIN = 'http://127.0.0.1:38147';

export interface WebhookSettings {
  enabled: boolean;
  publicOrigin: string;
  route: string;
  repository: string;
}

export const DEFAULT_WEBHOOK_SETTINGS: WebhookSettings = {
  enabled: false,
  publicOrigin: '',
  route: '/webhooks/github',
  repository: '',
};

export interface WebhookUpdate extends WebhookSettings {
  secret: string;
}

export type WebhookError =
  | 'invalidAddress'
  | 'invalidRoute'
  | 'invalidRepository'
  | 'invalidSecret'
  | 'storage'
  | 'listener';

export interface WebhookStatus {
  settings: WebhookSettings;
  listening: boolean;
  hasSecret: boolean;
  lastDeliveryAt: number | null;
  error?: WebhookError;
}

export function normalizePublicOrigin(value: string): string | null {
  const input = value.trim();
  if (!input) {
    return '';
  }

  if (!/^https:\/\/[^/?#\\\s]+\/?$/i.test(input)) {
    return null;
  }

  const url = URL.parse(input);
  return url && !url.username && !url.password ? url.origin : null;
}

export function isWebhookRoute(value: string): boolean {
  return value.length <= 180 && /^(\/[a-zA-Z0-9_-]+)+$/.test(value);
}

export function isWebhookRepository(value: string): boolean {
  return (
    /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(value) &&
    !/\/\.{1,2}$/.test(value)
  );
}

export function webhookPayloadUrl(settings: WebhookSettings): string {
  return settings.publicOrigin ? settings.publicOrigin + settings.route : '';
}
