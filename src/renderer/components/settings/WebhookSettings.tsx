import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CopyIcon, WebhookIcon } from '@primer/octicons-react';
import { Button, Stack, Text, TextInput } from '@primer/react';

import {
  DEFAULT_WEBHOOK_SETTINGS,
  WEBHOOK_LOCAL_ORIGIN,
  type WebhookStatus,
  webhookPayloadUrl,
} from '../../../shared/webhook';

import { Checkbox } from '../fields/Checkbox';
import { FieldLabel } from '../fields/FieldLabel';
import { Title } from '../primitives/Title';

export function WebhookSettings() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<WebhookStatus>();
  const [draft, setDraft] = useState(DEFAULT_WEBHOOK_SETTINGS);
  const [secret, setSecret] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    const api = window.gitify.webhook;
    void api
      .get()
      .then((result) => {
        if (mounted) {
          setStatus(result);
          setDraft(result.settings);
        }
      })
      .catch(() => {
        if (mounted) {
          setFeedback('unavailable');
        }
      });
    const off = api.onDelivery((at) => {
      setStatus((previous) => previous && { ...previous, lastDeliveryAt: at });
    });
    return () => {
      mounted = false;
      off();
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback('');
    try {
      const result = await window.gitify.webhook.save({ ...draft, secret });
      setFeedback(result.error ?? 'saved');
      if (!result.error) {
        setStatus(result);
        setDraft(result.settings);
        setSecret('');
      }
    } catch {
      setFeedback('unavailable');
    } finally {
      setBusy(false);
    }
  }

  async function copy(kind: 'public' | 'local') {
    try {
      const copied = await window.gitify.webhook.copyAddress(kind);
      setFeedback(copied ? 'copied' : 'copyFailed');
    } catch {
      setFeedback('copyFailed');
    }
  }

  const savedPayloadUrl = status?.listening
    ? webhookPayloadUrl(status.settings)
    : '';
  const savedLocalUrl = status?.listening
    ? WEBHOOK_LOCAL_ORIGIN + status.settings.route
    : '';
  const message = feedback || status?.error;
  const fields = [
    { key: 'publicOrigin', placeholder: 'https://hooks.example.com' },
    { key: 'route', placeholder: DEFAULT_WEBHOOK_SETTINGS.route },
    { key: 'repository', placeholder: 'owner/repository' },
  ] as const;

  return (
    <form onSubmit={save}>
      <Title icon={WebhookIcon}>{t('settings.webhook.title')}</Title>

      <Stack direction="vertical" gap="condensed">
        <Text size="small">{t('settings.webhook.description')}</Text>
        <fieldset className="min-w-0 space-y-2" disabled={!status || busy}>
          <Checkbox
            checked={draft.enabled}
            label={t('settings.webhook.enabled')}
            name="github-webhook-enabled"
            onChange={(event) =>
              setDraft({ ...draft, enabled: event.target.checked })
            }
          />
          {fields.map(({ key, placeholder }) => (
            <div className="space-y-1" key={key}>
              <FieldLabel
                label={t(`settings.webhook.${key}`)}
                name={`github-webhook-${key}`}
              />
              <TextInput
                block
                id={`github-webhook-${key}`}
                onChange={(event) =>
                  setDraft({ ...draft, [key]: event.target.value })
                }
                placeholder={placeholder}
                value={draft[key]}
              />
            </div>
          ))}
          <div className="space-y-1">
            <FieldLabel
              label={t('settings.webhook.secret')}
              name="github-webhook-secret"
            />
            <TextInput
              autoComplete="new-password"
              block
              id="github-webhook-secret"
              onChange={(event) => setSecret(event.target.value)}
              placeholder={
                status?.hasSecret ? t('settings.webhook.keepSecret') : undefined
              }
              type="password"
              value={secret}
            />
          </div>
          <Button disabled={busy} size="small" type="submit" variant="primary">
            {t('settings.webhook.save')}
          </Button>
        </fieldset>

        <Text className="font-semibold" size="small">
          {t(
            status?.listening
              ? 'settings.webhook.listening'
              : 'settings.webhook.stopped',
          )}
        </Text>
        {savedLocalUrl && (
          <>
            {[
              {
                kind: 'local' as const,
                url: savedLocalUrl,
                label: 'localAddress',
              },
              {
                kind: 'public' as const,
                url: savedPayloadUrl,
                label: 'payloadUrl',
              },
            ].map(
              ({ kind, url, label }) =>
                url && (
                  <div className="space-y-1" key={kind}>
                    <Text className="font-semibold" size="small">
                      {t(`settings.webhook.${label}`)}
                    </Text>
                    <div className="flex items-center gap-2">
                      <code className="min-w-0 grow select-all break-all text-xs">
                        {url}
                      </code>
                      <Button
                        aria-label={t(`settings.webhook.copy.${kind}`)}
                        disabled={busy}
                        leadingVisual={CopyIcon}
                        onClick={() => void copy(kind)}
                        size="small"
                        type="button"
                      >
                        {t('settings.webhook.copy.label')}
                      </Button>
                    </div>
                  </div>
                ),
            )}
            <Text size="small">
              {t(
                savedPayloadUrl
                  ? 'settings.webhook.githubSetup'
                  : 'settings.webhook.localOnly',
              )}
            </Text>
            {status?.lastDeliveryAt && (
              <Text size="small">
                {t('settings.webhook.lastDelivery', {
                  at: new Date(status.lastDeliveryAt).toLocaleString(
                    i18n.resolvedLanguage,
                  ),
                })}
              </Text>
            )}
          </>
        )}
        {message && (
          <Text role="status" size="small">
            {t(`settings.webhook.${message}`)}
          </Text>
        )}
      </Stack>
    </form>
  );
}
