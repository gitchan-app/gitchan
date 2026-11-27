import type { FC } from 'react';
import { useTranslation } from 'react-i18next';

import {
  PaintbrushIcon,
  SyncIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from '@primer/octicons-react';
import {
  Button,
  ButtonGroup,
  IconButton,
  Select,
  Stack,
  Text,
} from '@primer/react';

import { useAppContext } from '../../context/App';
import { Theme } from '../../types';
import { hasMultipleAccounts } from '../../utils/auth/utils';
import {
  canDecreaseZoom,
  canIncreaseZoom,
  decreaseZoom,
  increaseZoom,
  resetZoomLevel,
  zoomLevelToPercentage,
} from '../../utils/zoom';
import { Checkbox } from '../fields/Checkbox';
import { FieldLabel } from '../fields/FieldLabel';
import { Title } from '../primitives/Title';

export const AppearanceSettings: FC = () => {
  const { auth, settings, updateSetting } = useAppContext();
  const { t } = useTranslation();
  const zoomPercentage = zoomLevelToPercentage(window.gitify.zoom.getLevel());

  return (
    <fieldset>
      <Title icon={PaintbrushIcon}>{t('settings.appearance.title')}</Title>

      <Stack direction="vertical" gap="condensed">
        <Stack
          align="center"
          className="text-sm"
          direction="horizontal"
          gap="condensed"
        >
          <FieldLabel label={t('settings.appearance.theme')} name="theme" />
          <Select
            data-testid="settings-theme"
            id="theme"
            onChange={(evt) =>
              updateSetting('theme', evt.target.value as Theme)
            }
            value={settings.theme}
          >
            <Select.OptGroup
              label={t('settings.appearance.themeGroups.system')}
            >
              <Select.Option value={Theme.SYSTEM}>
                {t('settings.appearance.themes.system')}
              </Select.Option>
            </Select.OptGroup>
            <Select.OptGroup label={t('settings.appearance.themeGroups.light')}>
              <Select.Option value={Theme.LIGHT}>
                {t('settings.appearance.themes.lightDefault')}
              </Select.Option>
              <Select.Option value={Theme.LIGHT_COLORBLIND}>
                {t('settings.appearance.themes.lightColorblind')}
              </Select.Option>
              <Select.Option value={Theme.LIGHT_TRITANOPIA}>
                {t('settings.appearance.themes.lightTritanopia')}
              </Select.Option>
            </Select.OptGroup>
            <Select.OptGroup label={t('settings.appearance.themeGroups.dark')}>
              <Select.Option value={Theme.DARK}>
                {t('settings.appearance.themes.darkDefault')}
              </Select.Option>
              <Select.Option value={Theme.DARK_COLORBLIND}>
                {t('settings.appearance.themes.darkColorblind')}
              </Select.Option>
              <Select.Option value={Theme.DARK_TRITANOPIA}>
                {t('settings.appearance.themes.darkTritanopia')}
              </Select.Option>
              <Select.Option value={Theme.DARK_DIMMED}>
                {t('settings.appearance.themes.softDark')}
              </Select.Option>
            </Select.OptGroup>
          </Select>
        </Stack>

        <Checkbox
          checked={settings.increaseContrast}
          label={t('settings.appearance.increaseContrast')}
          name="increaseContrast"
          onChange={(evt) =>
            updateSetting('increaseContrast', evt.target.checked)
          }
          tooltip={
            <Text>{t('settings.appearance.increaseContrastDescription')}</Text>
          }
        />

        <Stack
          align="center"
          className="text-sm"
          direction="horizontal"
          gap="condensed"
        >
          <FieldLabel
            id="zoom-label"
            label={t('settings.appearance.zoom')}
            name="zoom"
          />

          <ButtonGroup
            aria-labelledby="zoom-label"
            className="ml-2"
            role="group"
          >
            <IconButton
              aria-label={t('settings.appearance.zoomOut')}
              data-testid="settings-zoom-out"
              disabled={!canDecreaseZoom(zoomPercentage)}
              icon={ZoomOutIcon}
              onClick={() => decreaseZoom(zoomPercentage)}
              size="small"
              unsafeDisableTooltip={true}
            />

            <Button
              aria-label={t('settings.appearance.zoomPercentage')}
              disabled
              size="small"
            >
              {zoomPercentage.toFixed(0)}%
            </Button>

            <IconButton
              aria-label={t('settings.appearance.zoomIn')}
              data-testid="settings-zoom-in"
              disabled={!canIncreaseZoom(zoomPercentage)}
              icon={ZoomInIcon}
              onClick={() => increaseZoom(zoomPercentage)}
              size="small"
              unsafeDisableTooltip={true}
            />

            <IconButton
              aria-label={t('settings.appearance.resetZoom')}
              data-testid="settings-zoom-reset"
              icon={SyncIcon}
              onClick={() => resetZoomLevel()}
              size="small"
              unsafeDisableTooltip={true}
              variant="danger"
            />
          </ButtonGroup>
        </Stack>

        <Checkbox
          checked={settings.showAccountHeader}
          label={t('settings.appearance.showAccountHeader')}
          name="showAccountHeader"
          onChange={(evt) =>
            updateSetting('showAccountHeader', evt.target.checked)
          }
          tooltip={
            <Text>{t('settings.appearance.showAccountHeaderDescription')}</Text>
          }
          visible={!hasMultipleAccounts(auth)}
        />

        <Checkbox
          checked={settings.wrapNotificationTitle}
          label={t('settings.appearance.showFullTitle')}
          name="wrapNotificationTitle"
          onChange={(evt) =>
            updateSetting('wrapNotificationTitle', evt.target.checked)
          }
          tooltip={
            <Text>{t('settings.appearance.showFullTitleDescription')}</Text>
          }
        />
      </Stack>
    </fieldset>
  );
};
