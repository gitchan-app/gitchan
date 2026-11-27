import type { FC } from 'react';
import { useTranslation } from 'react-i18next';

import { DevicesIcon } from '@primer/octicons-react';
import { Stack, Text } from '@primer/react';

import { APPLICATION } from '../../../shared/constants';

import { useAppContext } from '../../context/App';
import { Checkbox } from '../fields/Checkbox';
import { Title } from '../primitives/Title';

export const TraySettings: FC = () => {
  const { settings, updateSetting } = useAppContext();
  const { t } = useTranslation();

  return (
    <fieldset>
      <Title icon={DevicesIcon}>{t('settings.tray.title')}</Title>

      <Stack direction="vertical" gap="condensed">
        <Checkbox
          checked={settings.showNotificationsCountInTray}
          label={t('settings.tray.showCount')}
          name="showNotificationsCountInTray"
          onChange={(evt) =>
            updateSetting('showNotificationsCountInTray', evt.target.checked)
          }
          tooltip={<Text>{t('settings.tray.showCountDescription')}</Text>}
          visible={window.gitify.platform.isMacOS()}
        />

        <Checkbox
          checked={settings.useUnreadActiveIcon}
          label={t('settings.tray.highlightUnread')}
          name="useUnreadActiveIcon"
          onChange={(evt) =>
            updateSetting('useUnreadActiveIcon', evt.target.checked)
          }
          tooltip={
            <Text>
              {t('settings.tray.highlightUnreadDescription', {
                appName: APPLICATION.NAME,
              })}
            </Text>
          }
        />

        <Checkbox
          checked={settings.useAlternateIdleIcon}
          label={t('settings.tray.alternateIcon')}
          name="useAlternateIdleIcon"
          onChange={(evt) =>
            updateSetting('useAlternateIdleIcon', evt.target.checked)
          }
          tooltip={
            <Stack direction="vertical" gap="condensed">
              <Text>
                {t('settings.tray.alternateIconDescription', {
                  appName: APPLICATION.NAME,
                })}
              </Text>
              <Text>
                {t('settings.tray.alternateIconDarkThemeDescription')}
              </Text>
            </Stack>
          }
        />
      </Stack>
    </fieldset>
  );
};
