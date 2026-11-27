import { type FC, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, Stack, Text, useConfirm } from '@primer/react';

import { useAppContext } from '../../context/App';
import { rendererLogInfo } from '../../utils/logger';

export const SettingsReset: FC<{ onReset?: () => void }> = ({ onReset }) => {
  const { resetSettings } = useAppContext();
  const { t } = useTranslation();
  const [error, setError] = useState('');

  const confirm = useConfirm();

  const handleReset = async () => {
    const confirmed = await confirm({
      title: t('settings.reset.title'),
      content: t('settings.reset.description'),

      confirmButtonContent: t('settings.reset.confirm'),
      cancelButtonContent: t('settings.reset.cancel'),
      confirmButtonType: 'danger',
    });

    if (confirmed) {
      try {
        const webhook = await window.gitify.webhook.reset();
        if (webhook.error) {
          setError('storage');
          return;
        }
      } catch {
        setError('unavailable');
        return;
      }
      setError('');
      resetSettings();
      onReset?.();
      rendererLogInfo('settingsReset', 'Settings have been reset to defaults');
    }
  };

  return (
    <Stack align="center">
      <Button
        className="w-[200px]"
        data-testid="settings-reset"
        onClick={handleReset}
        variant="danger"
      >
        {t('settings.reset.button')}
      </Button>
      {error && (
        <Text role="status" size="small">
          {t(`settings.webhook.${error}`)}
        </Text>
      )}
    </Stack>
  );
};
