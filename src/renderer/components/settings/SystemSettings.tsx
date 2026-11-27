import { type FC, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DeviceDesktopIcon, SyncIcon } from '@primer/octicons-react';
import {
  Button,
  ButtonGroup,
  IconButton,
  Select,
  Stack,
  Text,
} from '@primer/react';

import { APPLICATION } from '../../../shared/constants';

import { useAppContext } from '../../context/App';
import { defaultSettings } from '../../context/defaults';
import {
  changeLanguage,
  getCurrentLanguage,
  type Language,
  SUPPORTED_LANGUAGES,
} from '../../i18n';
import { OpenPreference } from '../../types';
import {
  canDecreaseVolume,
  canIncreaseVolume,
  decreaseVolume,
  increaseVolume,
} from '../../utils/notifications/sound';
import { Checkbox } from '../fields/Checkbox';
import { FieldLabel } from '../fields/FieldLabel';
import { RadioGroup } from '../fields/RadioGroup';
import { VolumeDownIcon } from '../icons/VolumeDownIcon';
import { VolumeUpIcon } from '../icons/VolumeUpIcon';
import { Title } from '../primitives/Title';

export const SystemSettings: FC = () => {
  const { settings, updateSetting } = useAppContext();
  const { t } = useTranslation();
  const [currentLanguage, setCurrentLanguage] = useState<Language>(
    getCurrentLanguage(),
  );

  const handleLanguageChange = (language: Language) => {
    setCurrentLanguage(language);
    changeLanguage(language);
  };

  return (
    <fieldset>
      <Title icon={DeviceDesktopIcon}>{t('settings.system.title')}</Title>

      <Stack direction="vertical" gap="condensed">
        <Stack
          align="center"
          className="text-sm"
          direction="horizontal"
          gap="condensed"
        >
          <FieldLabel label={t('settings.system.language')} name="language" />

          <Select
            data-testid="settings-language"
            id="language"
            onChange={(evt) =>
              handleLanguageChange(evt.target.value as Language)
            }
            value={currentLanguage}
          >
            {Object.keys(SUPPORTED_LANGUAGES).map((lang) => (
              <Select.Option key={lang} value={lang}>
                {t(`settings.system.languages.${lang}`)}
              </Select.Option>
            ))}
          </Select>
        </Stack>

        <RadioGroup
          label={t('settings.system.openLinks')}
          name="openLinks"
          onChange={(evt) => {
            updateSetting('openLinks', evt.target.value as OpenPreference);
          }}
          options={[
            {
              label: t('settings.system.openForeground'),
              value: OpenPreference.FOREGROUND,
            },
            {
              label: t('settings.system.openBackground'),
              value: OpenPreference.BACKGROUND,
            },
          ]}
          tooltip={
            <Stack direction="vertical" gap="condensed">
              <Text>{t('settings.system.openLinksDescription')}</Text>
              <Text>
                <Text as="strong">{t('settings.system.openForeground')}</Text>{' '}
                {t('settings.system.openForegroundDescription')}
              </Text>
              <Text>
                <Text as="strong">{t('settings.system.openBackground')}</Text>{' '}
                {t('settings.system.openBackgroundDescription')}
              </Text>
            </Stack>
          }
          value={settings.openLinks}
        />

        <Checkbox
          checked={settings.keyboardShortcut}
          label={t('settings.system.keyboardShortcut')}
          name="keyboardShortcut"
          onChange={(evt) =>
            updateSetting('keyboardShortcut', evt.target.checked)
          }
          tooltip={
            <div>
              {t('settings.system.keyboardShortcutDescription')}{' '}
              <Text as="strong" className="text-gitify-caution">
                {APPLICATION.DEFAULT_KEYBOARD_SHORTCUT}
              </Text>
            </div>
          }
        />

        <Checkbox
          checked={settings.showNotifications}
          label={t('settings.system.showSystemNotifications')}
          name="showNotifications"
          onChange={(evt) =>
            updateSetting('showNotifications', evt.target.checked)
          }
          tooltip={
            <Text>
              {t('settings.system.showSystemNotificationsDescription')}
            </Text>
          }
        />

        <Stack
          align="center"
          className="text-sm"
          direction="horizontal"
          gap="condensed"
        >
          <Checkbox
            checked={settings.playSound}
            label={t('settings.system.playSound')}
            name="playSound"
            onChange={(evt) => updateSetting('playSound', evt.target.checked)}
            tooltip={<Text>{t('settings.system.playSoundDescription')}</Text>}
          />

          <Text
            className="sr-only"
            hidden={!settings.playSound}
            id="notificationVolume-label"
          >
            {t('settings.system.volume')}
          </Text>

          <ButtonGroup
            aria-labelledby="notificationVolume-label"
            className="ml-2"
            data-testid="settings-volume-group"
            hidden={!settings.playSound}
            role="group"
          >
            <IconButton
              aria-label={t('settings.system.volumeDown')}
              data-testid="settings-volume-down"
              disabled={!canDecreaseVolume(settings.notificationVolume)}
              icon={VolumeDownIcon}
              onClick={() => {
                updateSetting(
                  'notificationVolume',
                  decreaseVolume(settings.notificationVolume),
                );
              }}
              size="small"
              unsafeDisableTooltip={true}
            />

            <Button
              aria-label={t('settings.system.volumePercentage')}
              disabled
              size="small"
            >
              {settings.notificationVolume.toFixed(0)}%
            </Button>

            <IconButton
              aria-label={t('settings.system.volumeUp')}
              data-testid="settings-volume-up"
              disabled={!canIncreaseVolume(settings.notificationVolume)}
              icon={VolumeUpIcon}
              onClick={() => {
                updateSetting(
                  'notificationVolume',
                  increaseVolume(settings.notificationVolume),
                );
              }}
              size="small"
              unsafeDisableTooltip={true}
            />

            <IconButton
              aria-label={t('settings.system.resetVolume')}
              data-testid="settings-volume-reset"
              icon={SyncIcon}
              onClick={() => {
                updateSetting(
                  'notificationVolume',
                  defaultSettings.notificationVolume,
                );
              }}
              size="small"
              unsafeDisableTooltip={true}
              variant="danger"
            />
          </ButtonGroup>
        </Stack>

        <Checkbox
          checked={settings.openAtStartup}
          label={t('settings.system.openAtStartup')}
          name="openAtStartup"
          onChange={(evt) => updateSetting('openAtStartup', evt.target.checked)}
          tooltip={<Text>{t('settings.system.openAtStartupDescription')}</Text>}
          visible={!window.gitify.platform.isLinux()}
        />
      </Stack>
    </fieldset>
  );
};
